/* Product search of the main page. Replaces the older search interface, which stays in the page hidden.
   Product text is only ever written with textContent. */
(() => {
  'use strict';
  if (!window.BlinkerCatalogueDataReady) return;
  const main = document.querySelector('main');
  const oldFilters = document.getElementById('product-filters');
  const selects = ['family', 'catalog', 'sort'].map(id => document.getElementById(id));
  const [family, catalog, sort] = selects;
  const hourtec = new Set(window.QUICK_DATA.hourtec);
  let catalogueContext, catalogueScope, referenceFamily, readingCatalogueFilter;
  const photos = typeof searchPhotos === 'undefined' ? {} : searchPhotos;
  const pageSize = 30;
  const salesPageSize = 8;
  const salesPdfUrl = '/api/top-vendas?format=pdf';
  let salesPage = 1, salesPageCount = 0, salesPdfPages;
  let salesPdfSource, salesPageRequest, salesImagePage, salesImageUrl;
  const quantities = new Intl.NumberFormat('pt-PT');
  let salesRanking, salesSearch, loadingSales, salesLoadError;
  const euros = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 });
  const promotions = window.QUICK_DATA.promotions || {};
  const monthlyPromotions = window.QUICK_DATA.monthlyPromotions || {};
  const volumePromotions = window.QUICK_DATA.volumePromotions || {};
  const campaigns = { tools: promotions, monthly: monthlyPromotions, volume: volumePromotions, sortidos: window.QUICK_DATA.sortidosPromotions || {} };
  function activeCampaign() {
    if (catalogueScope) return catalogueScope.campaign;
    const query = input.value;
    if (QuickSearch.monthlyPromotionQuery(query)) return 'monthly';
    if (QuickSearch.toolsPromotionQuery(query)) return 'tools';
    if (QuickSearch.volumePromotionQuery(query)) return 'volume';
    if (/sortidos/i.test(query) && /promo/i.test(query)) return 'sortidos';
  }

  const campaignTitles = {
    monthly: 'Promoções de dezembro',
    tools: 'Promoções de ferramentas',
    volume: 'Promoções de Volume',
    sortidos: 'Sortidos em promoção',
  };
  const campaignOrder = ['monthly', 'tools', 'volume', 'sortidos'];

  function offerFor(campaign, ref) {
    if (campaign !== 'tools') return campaigns[campaign][ref];
    const price = promotions[ref];
    if (price != null) return { prices: [[Math.round(price * 100), '']], page: window.QUICK_DATA.toolsPromotionPages?.[ref] };
  }

  function offerQuantity(condition) {
    const match = condition.match(/^(?:na compra de\s+|compra de\s+|a partir de\s+|mín(?:imo)?\.?\s*(?:de\s+)?)?(\d+)\s*(?:unidades?\b|uni?d?s?\.?\s*$|un\.?\s*$|$)/i);
    const quantity = Number(match?.[1]);
    return Number.isSafeInteger(quantity) && quantity > 0 ? quantity : undefined;
  }

  function promotionTiers(campaign, offer) {
    return offer.prices.map(([cents, condition, unit, printedQuantity]) => {
      const pack = unit === 'pack' || (!unit && (offer.pack || campaign === 'sortidos'));
      const perUnit = unit === 'unit' || campaign === 'volume';
      const quantity = printedQuantity ?? (perUnit ? offerQuantity(condition) : undefined);
      const total = cents && (pack || (perUnit && quantity))
        ? cents * (perUnit && !pack ? quantity : 1)
        : undefined;
      return { cents, condition, pack, perUnit, quantity, total };
    });
  }

  function productOffers(ref) {
    const active = activeCampaign();
    const ordered = active ? [active, ...campaignOrder.filter(campaign => campaign !== active)] : campaignOrder;
    return ordered.flatMap(campaign => {
      const offer = offerFor(campaign, ref);
      if (!offer) return [];
      const tiers = promotionTiers(campaign, offer);
      if (tiers.every(tier => tier.quantity != null)) tiers.sort((a, b) => a.quantity - b.quantity);
      return [{ campaign, contents: offer.contents, pages: offer.pages ?? (offer.page ? [offer.page] : []), tiers }];
    });
  }

  function displayedPrice(product) {
    const ref = String(product[0]);
    const [offer] = productOffers(ref);
    if (offer) return offer.tiers[0].total;
    const amounts = regularAmounts(ref);
    return Array.isArray(amounts) ? amounts[0].totalCents : undefined;
  }
  let search, found, selected = [], openStep, shown = pageSize, timer;
  const catalogued = window.QUICK_DATA.sections;
  const sections = ref => (catalogued.refs[ref] || []).map(id => catalogued.titles[id]);
  const catalogueSources = window.QUICK_DATA.catalogueSources;
  const tabled = window.QUICK_DATA.catalogue;
  function catalogEntry(ref) {
    if (!Object.hasOwn(tabled.refs, ref)) return undefined;
    const [id, finish, values] = tabled.refs[ref];
    const { table, norm, columns } = tabled.tables[id];
    return { table, norm, finish, values: columns.map((name, i) => [name, values[i]]) };
  }
  const described = { sections, catalog: catalogEntry };
  const guided = window.BlinkerGuidedCharacteristics?.createGuide(window.QUICK_DATA.guidedCharacteristics);
  const guidedSelected = new Map();
  let guidedExpanded = false;
  const guidedScope = () => selectedCatalogueSlug();

  // "Selagem de cobre · A 10,2 · B 15,9": what the catalogue table says, under the name.
  function tableLine(ref) {
    const entry = catalogEntry(ref);
    if (!entry) return null;
    const values = entry.values.filter(([, value]) => value)
      .map(([name, value]) => name.replace(' (mm)', '') + ' ' + value);
    return [entry.table, ...values].join(' · ');
  }

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function control(className, text) {
    const node = make('button', className, text);
    node.type = 'button';
    return node;
  }

  const bar = document.querySelector('.rq-bar');
  const form = bar.querySelector('form');
  const input = document.getElementById('rq-q');
  const searchPlaceholder = input.placeholder;
  const searchLabel = input.getAttribute('aria-label');
  const clear = bar.querySelector('.rq-clear');
  const filtersButton = bar.querySelector('.rq-filters-button');
  const microphone = bar.querySelector('.rq-microphone');
  const voiceStatus = make('p', 'rq-voice-status');
  voiceStatus.setAttribute('role', 'status');
  const filters = make('div', 'rq-filters');
  filters.id = 'rq-filters';
  filters.hidden = true;
  filtersButton.setAttribute('aria-controls', filters.id);
  filters.append(oldFilters);
  const hideFilters = control('rq-hide-filters', 'Ocultar filtros');
  hideFilters.hidden = true;
  hideFilters.setAttribute('aria-controls', filters.id);
  const familyLabel = family.closest('label');
  const globalFamilyOptions = [...family.options];
  const subfamilyLabel = make('label', '', 'Subfamília');
  const subfamily = make('select');
  subfamily.id = 'subfamily';
  subfamilyLabel.append(subfamily);
  subfamilyLabel.hidden = true;
  familyLabel.after(subfamilyLabel);
  selects.splice(1, 0, subfamily);
  const chips = make('div', 'rq-chips');
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', 'Refinar resultados');
  const familyLock = control('rq-family-prefix');
  familyLock.hidden = true;
  input.before(familyLock);
  familyLock.onclick = () => {
    setReferenceFamily();
    restart();
    input.focus();
  };
  const options = make('div', 'rq-options');
  options.id = 'rq-options';
  options.setAttribute('role', 'group');
  options.hidden = true;
  const scopeLabel = make('span', 'sx-sr');
  scopeLabel.id = 'rq-scope';
  scopeLabel.setAttribute('role', 'status');
  bar.append(form, scopeLabel, voiceStatus, filters, hideFilters, chips, options);
  const wiperFinder = window.BlinkerWiperUI?.mount(window.QUICK_DATA.wiperFitments,{
    openProduct(ref,trigger,navigation){openProduct([ref],trigger,navigation);},
    price:applyTariff,
    openSource(page){window.openCatalogPage('limpa-para-brisas',page,undefined,{});},
    home(){
      document.dispatchEvent(new CustomEvent('rq-catalogue',{detail:undefined}));
      setReferenceFamily();for(const field of selects)field.selectedIndex=0;
      input.value='';restart();input.focus({preventScroll:true});
    }
  });
  if(wiperFinder)bar.append(wiperFinder.shortcut);
  const area = make('div', 'rq-area');
  const notice = make('p', 'rq-notice');
  notice.setAttribute('aria-live', 'polite');
  notice.hidden = true;
  const status = make('p', 'rq-status', 'A preparar a pesquisa…');
  status.setAttribute('aria-live', 'polite');
  const list = make('ul', 'rq-results');
  const more = control('rq-more', 'Mostrar mais');
  more.hidden = true;
  const productResults = make('div');
  const guidedPanel = make('section','rq-guided');
  guidedPanel.hidden = true;
  guidedPanel.setAttribute('aria-label','Pesquisa guiada por características documentadas');
  const guidedHeader = make('div','rq-guided-header');
  const guidedHeading = make('h2','', 'Pesquisa guiada');
  const guidedClear = control('rq-guided-clear','Limpar características');
  guidedClear.hidden = true;
  guidedClear.onclick = () => { guidedSelected.clear(); shown=pageSize; salesPage=1; render(); };
  guidedHeader.append(guidedHeading,guidedClear);
  const guidedNote = make('p','rq-guided-note');
  const guidedFields = make('div','rq-guided-fields');
  const guidedMore = control('rq-guided-more','Mais características');
  guidedMore.hidden=true;
  guidedMore.onclick=()=>{guidedExpanded=!guidedExpanded;render();};
  guidedPanel.append(guidedHeader,guidedNote,guidedFields,guidedMore);

  const leafletUrls = Object.fromEntries(Object.keys(campaigns).map(campaign =>
    [campaign, document.getElementById('sx-' + campaign + '-promotion')?.dataset.leaflet]));
  const leaflet = make('a', 'rq-leaflet', 'Abrir folheto original (PDF)');
  leaflet.hidden = true;
  leaflet.target = '_blank';
  leaflet.rel = 'noopener noreferrer';
  const retrySales = control('rq-more', 'Tentar novamente');
  retrySales.hidden = true;
  retrySales.onclick = loadSalesRanking;
  const salesReader = make('section', 'rq-sales-reader');
  salesReader.hidden = true;
  salesReader.setAttribute('aria-label', 'Catálogo Top Vendas Blinker');
  const salesSheet = make('div', 'rq-sales-sheet');
  salesSheet.tabIndex = 0;
  salesSheet.setAttribute('aria-label', 'Página do catálogo');
  const salesImage = control('rq-sales-pdf-page');
  salesImage.setAttribute('aria-label', 'Abrir página do PDF');
  const salesImageStatus = make('p', 'rq-sales-pdf-status');
  salesImageStatus.setAttribute('role', 'status');
  salesSheet.append(salesImage, salesImageStatus);
  const pagination = make('nav', 'rq-sales-pagination');
  pagination.setAttribute('aria-label', 'Páginas do Top Vendas');
  const salesPrevious = control('', '‹');
  const salesNext = control('', '›');
  salesPrevious.setAttribute('aria-label', 'Página anterior');
  salesNext.setAttribute('aria-label', 'Página seguinte');
  const salesPagePicker = make('select');
  const salesPageLabel = make('label', '', 'Página');
  salesPageLabel.append(salesPagePicker);
  const salesFullscreen = control('rq-sales-fullscreen', 'Abrir PDF');
  const salesPageStatus = make('p', 'sx-sr');
  salesPageStatus.setAttribute('aria-live', 'polite');
  pagination.append(salesPrevious, salesPageLabel, salesNext, salesFullscreen);
  salesReader.append(salesSheet, pagination, salesPageStatus);
  productResults.append(leaflet, notice, status, guidedPanel, retrySales, salesReader, list, more);

  salesPrevious.onclick = () => turnSalesPage(salesPage - 1);
  salesNext.onclick = () => turnSalesPage(salesPage + 1);
  salesPagePicker.onchange = () => turnSalesPage(Number(salesPagePicker.value));
  salesFullscreen.onclick = salesImage.onclick = () => document.dispatchEvent(new Event('rq-sales-fullscreen'));
  salesSheet.addEventListener('rq-sales-swipe', ({ detail }) => turnSalesPage(salesPage + detail));
  salesReader.addEventListener('keydown', event => {
    if (event.target === salesPagePicker || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    turnSalesPage(salesPage + (event.key === 'ArrowLeft' ? -1 : 1));
  });

  function turnSalesPage(page) {
    if (page === salesPage || page < 1 || page > salesPageCount) return;
    const previouslyFocused = document.activeElement;
    salesPage = page;
    render();
    if (!previouslyFocused.isConnected || previouslyFocused.disabled) {
      salesSheet.focus({ preventScroll: true });
    }
  }

  function getSalesPdfSource() {
    return salesPdfSource ??= fetch(salesPdfUrl, { credentials: 'same-origin' })
      .then(async response => {
        if (!response.ok) throw new Error('PDF indisponível');
        return URL.createObjectURL(await response.blob());
      })
      .catch(error => {
        salesPdfSource = undefined;
        throw error;
      });
  }

  function animateSalesSheet(oldPage, url, direction) {
    if (!oldPage || !url) return;
    if (!direction || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      URL.revokeObjectURL(url);
      return;
    }
    const layer = make('div', 'sx-page-turn');
    layer.dataset.direction = direction;
    layer.inert = true;
    layer.setAttribute('aria-hidden', 'true');
    const leaf = make('div', 'sx-page-turn-leaf');
    leaf.append(oldPage);
    layer.append(leaf);
    salesSheet.append(layer);
    const clear = () => {
      layer.remove();
      URL.revokeObjectURL(url);
    };
    leaf.addEventListener('animationend', clear, { once: true });
    leaf.addEventListener('animationcancel', clear, { once: true });
  }

  async function showSalesPdfPage(number) {
    if (salesPageRequest?.number === number || (!salesPageRequest && salesImagePage === number)) return;
    salesPageRequest?.controller.abort();
    const controller = new AbortController();
    const { signal } = controller;
    salesPageRequest = { number, controller };
    salesImageStatus.textContent = 'A carregar a página…';
    salesImageStatus.hidden = false;
    let imageUrl;
    try {
      const url = await getSalesPdfSource();
      signal.throwIfAborted();
      const blob = await window.BlinkerRenderLeaflet({ url, pages: salesPdfPages }, number, signal);
      signal.throwIfAborted();
      const image = make('img');
      image.alt = 'Top Vendas Blinker · página ' + number;
      imageUrl = URL.createObjectURL(blob);
      image.src = imageUrl;
      await image.decode();
      signal.throwIfAborted();
      const previous = salesImage.firstElementChild;
      const direction = salesImagePage == null ? undefined : number > salesImagePage ? 'forward' : 'backward';
      salesImage.replaceChildren(image);
      animateSalesSheet(previous, salesImageUrl, direction);
      salesImagePage = number;
      salesImageUrl = imageUrl;
      imageUrl = undefined;
      salesImageStatus.hidden = true;
    } catch {
      if (!signal.aborted) {
        salesImageStatus.replaceChildren('Não foi possível carregar a página. ');
        const retry = control('', 'Tentar novamente');
        retry.onclick = () => showSalesPdfPage(number);
        salesImageStatus.append(retry);
      }
    } finally {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      if (salesPageRequest?.controller === controller) salesPageRequest = undefined;
    }
  }

  function loadSalesRanking() {
    if (salesRanking || loadingSales) return;
    loadingSales = true;
    salesLoadError = false;
    fetch('/api/top-vendas', { credentials: 'same-origin', cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error('Ranking indisponível');
        const { rows, pages } = await response.json();
        if (!Array.isArray(rows) || pages !== Math.ceil(rows.length / salesPageSize)) {
          throw new Error('Edição do catálogo inválida');
        }
        const products = new Map(PRODUCTS.map(product => [String(product[0]), product]));
        const ranking = new Map(rows.map(([position, ref, description, quantity], index) => [
          ref,
          { position, quantity, page: Math.floor(index / salesPageSize) + 1,
            product: products.get(ref) || [ref, description, null, '', ''] },
        ]));
        salesPdfPages = pages;
        salesSearch = QuickSearch.createSearch(BlinkSearch, [...ranking.values()].map(entry => entry.product), window.QUICK_DATA);
        salesRanking = ranking;
      })
      .catch(() => { salesLoadError = true; })
      .finally(() => {
        loadingSales = false;
        if (!catalogueScope?.ranking) return;
        run();
        followProductLink();
      });
    if (catalogueScope?.ranking) run();
  }

  const questionHint = make('p', 'rq-status', 'Carrega na lupa ou em Enter para ver a resposta.');
  questionHint.hidden = true;
  const answerPanel = make('section', 'rq-chat');
  answerPanel.setAttribute('aria-label', 'Resposta do catálogo');
  answerPanel.setAttribute('aria-live', 'polite');
  answerPanel.hidden = true;
  area.append(productResults, questionHint, answerPanel);
  // Results sit directly under the box, above the buttons of the other sections.
  main.prepend(area);

  let reply, previous, chatCatalogue, submittedQuestion, activeAnswer;

  function showSource({ slug, name, page, title }, ref) {
    const source = control('rq-chat-source', name + ' · pág. ' + page + (title ? ' · ' + title : ''));
    source.onclick = () => window.openCatalogPage(slug, page, ref);
    return source;
  }

  async function answerQuestion(text, accept, slug) {
    reply ??= CatalogueChat.createReply(BlinkSearch, PRODUCTS, search, ObjectiveSearch);
    const answer = { ...reply(text, previous, accept), text };
    activeAnswer = answer;
    const response = make('div', 'rq-chat-message');
    const summary = make('p', '', answer.message);
    response.append(summary);
    if (answer.usage) response.append(make('p', '', answer.usage));
    for (const product of answer.entries) {
      const evidence = answer.evidence?.get(String(product[0]));
      if (!evidence || (slug && evidence.slug !== slug)) continue;
      if (evidence.note) response.append(make('p', '', String(product[0]) + ' · ' + evidence.note));
      response.append(showSource(evidence, String(product[0])));
    }
    answerPanel.replaceChildren(response);
    if (answer.entries.length) previous = answer;
    if (!answer.terms?.length) return;
    try {
      chatCatalogue ??= fetch(OBJECTIVE_PAGES_URL).then(result => {
        if (!result.ok) throw new Error('Índice indisponível');
        return result.json();
      }).catch(error => {
        chatCatalogue = undefined;
        throw error;
      });
      const pages = ObjectiveSearch.catalogueMatches(await chatCatalogue, answer.terms, slug);
      if (!pages.length || activeAnswer !== answer || input.value.trim() !== text) return;
      if (answer.entries.length) {
        const refs = new Set(answer.entries.map(product => String(product[0])));
        response.append(...pages.filter(page => page.references.some(ref => refs.has(ref))).slice(0, 3).map(showSource));
        return;
      }
      const related = CatalogueChat.productsFromPages(pages, accept ? PRODUCTS.filter(accept) : PRODUCTS,
        name => ObjectiveSearch.terms(BlinkSearch.normalize, name));
      if (related.entries.length) {
        Object.assign(answer, related);
        previous = answer;
        summary.textContent = 'Produtos relacionados com a pergunta. Consulta a ficha para confirmar a aplicação.';
        const sources = [...new Set(related.evidence.values())];
        response.append(...sources.map(showSource));
        run();
        return;
      }
      summary.textContent = 'Encontrei páginas relacionadas. Consulta-as para confirmar o produto adequado.';
      response.append(...pages.slice(0, 3).map(showSource));
    } catch {
      // A failure to load related pages leaves the initial result available.
    }
  }

  const sparco = window.QUICK_DATA.sparcoPrices;
  const sparcoPriceLabel = 'Preços de tabela sem IVA';
  function sparcoModels(path) {
    if (!path) return null;
    const match = new URL(path, location.href).pathname.match(/\/catalogs\/calcado-sparco\/page-(\d+)\.webp$/);
    return match ? sparco.pages[Number(match[1])] : null;
  }

  function sparcoProductImage(image, [, right, center]) {
    // The Sparco price coordinates anchor the upper-right corner of each model card.
    const scaleX = image.naturalWidth / sparco.width;
    const scaleY = image.naturalHeight / sparco.height;
    const left = Math.floor((right - 490) * scaleX);
    const top = Math.floor((center - 22) * scaleY);
    const width = Math.ceil((right + 16) * scaleX) - left;
    const height = Math.ceil((center + 225) * scaleY) - top;
    const crop = make('canvas');
    crop.width = width;
    crop.height = height;
    crop.setAttribute('role', 'img');
    crop.setAttribute('aria-label', image.alt);
    crop.getContext('2d').drawImage(image, left, top, width, height, 0, 0, width, height);
    return crop;
  }

  function sparcoLabels(path) {
    const models = sparcoModels(path);
    if (!models) return null;

    function svg(tag, attributes, text = '') {
      const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
      element.textContent = text;
      return element;
    }
    const overlay = svg('svg', {
      viewBox: `0 0 ${sparco.width} ${sparco.height}`,
      class: 'rq-sparco-labels',
      'aria-label': sparcoPriceLabel,
    });
    for (const [code, right, center, prices] of models) {
      // The white field in the source ends just after the printed code.
      const left = right - 145;
      const label = svg('g', {});
      label.append(
        svg('title', {}, code + ' · ' + prices.join(' / ')),
        svg('rect', { x: left, y: center - 15, width: 147, height: 30, fill: '#fff' }),
        svg('text', { x: left + 2, y: center, 'dominant-baseline': 'central', fill: '#00356d',
          'font-size': 11.5, textLength: 69, lengthAdjust: 'spacingAndGlyphs' }, code),
      );
      const lineHeight = 9;
      prices.forEach((price, index) => {
        label.append(svg('text', {
          x: right, y: center + (index - (prices.length - 1) / 2) * lineHeight,
          'text-anchor': 'end', 'dominant-baseline': 'central',
          'font-size': prices.length === 1 ? 12 : 8.5,
          ...(price.includes('Sob consulta') ? { textLength: 68, lengthAdjust: 'spacingAndGlyphs' } : {}),
          fill: '#813400',
        }, price));
      });
      overlay.append(label);
    }
    return overlay;
  }

  const catalogueImage = document.getElementById('catalog-image');
  const catalogueImageLink = document.getElementById('catalog-zoom');
  const sparcoNote = make('p', 'rq-sparco-note', sparcoPriceLabel);
  sparcoNote.hidden = true;
  catalogueImageLink.before(sparcoNote);
  const sparcoSheet = make('span', 'rq-sparco-sheet');
  function updateSparcoLabels() {
    const labels = sparcoLabels(catalogueImage.getAttribute('src'));
    sparcoNote.hidden = !labels;
    if (labels) {
      if (!sparcoSheet.isConnected) {
        catalogueImage.before(sparcoSheet);
        sparcoSheet.append(catalogueImage);
      }
      sparcoSheet.replaceChildren(catalogueImage, labels);
    } else if (sparcoSheet.isConnected) {
      sparcoSheet.replaceWith(catalogueImage);
    }
  }
  new MutationObserver(updateSparcoLabels).observe(catalogueImage, {
    attributes: true, attributeFilter: ['src'],
  });

  const viewer = make('dialog', 'rq-viewer');
  viewer.setAttribute('aria-label', 'Imagem do produto ou catálogo');
  const toolbar = make('div', 'rq-viewer-toolbar');
  const promotionReference = make('strong', 'rq-promotion-label rq-viewer-reference');
  promotionReference.hidden = true;
  const viewerExplanation = make('span');
  const promotionPdf = make('a', 'rq-leaflet', 'Abrir página no PDF');
  promotionPdf.hidden = true;
  promotionPdf.target = '_blank';
  promotionPdf.rel = 'noopener noreferrer';
  const close = control('', 'Fechar ✕');
  const zoom = control('', 'Ampliar');
  const message = make('p', 'rq-viewer-status');
  message.setAttribute('role', 'status');
  const frame = make('div', 'rq-viewer-frame');
  const cataloguePrices = window.BlinkerCataloguePrices;
  const pvp = control('', cataloguePrices.label);
  pvp.hidden = true;
  pvp.setAttribute('aria-controls', 'rq-viewer-prices');
  pvp.setAttribute('aria-expanded', 'false');
  const pricePanel = make('div', 'rq-viewer-prices');
  pricePanel.id = 'rq-viewer-prices';
  pricePanel.hidden = true;
  pvp.onclick = () => {
    pricePanel.hidden = !pricePanel.hidden;
    pvp.setAttribute('aria-expanded', String(!pricePanel.hidden));
  };
  toolbar.append(promotionReference, viewerExplanation, promotionPdf, pvp, close, zoom);
  viewer.append(toolbar, message, pricePanel, frame);
  document.body.append(viewer);

  let viewing, imageUrl, originalSources;
  function clearViewer() {
    viewing?.abort();
    viewing = null;
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = null;
    frame.replaceChildren();
    frame.classList.remove('rq-zoomed');
    promotionReference.hidden = true;
    viewerExplanation.replaceChildren();
    viewerExplanation.hidden = true;
    promotionPdf.hidden = true;
    promotionPdf.removeAttribute('href');
    pvp.hidden = true;
    pvp.setAttribute('aria-expanded', 'false');
    pricePanel.hidden = true;
    pricePanel.replaceChildren();
    zoom.textContent = 'Ampliar';
    zoom.disabled = true;
  }
  close.onclick = () => viewer.close();
  viewer.addEventListener('close', () => { if (!viewer.open) clearViewer(); });
  zoom.onclick = () => {
    const expanded = frame.classList.toggle('rq-zoomed');
    zoom.textContent = expanded ? 'Ajustar ao ecrã' : 'Ampliar';
    if (!expanded) frame.scrollTo(0, 0);
  };

  function sources() {
    originalSources ??= fetch(IMAGE_SOURCES_URL).then(response => {
      if (!response.ok) throw new Error('Catálogos originais indisponíveis.');
      return response.json();
    }).catch(error => {
      originalSources = null;
      throw error;
    });
    return originalSources;
  }

  function cataloguePdfPage(path, registry) {
    const match = new URL(path, location.href).pathname.match(/\/catalogs\/([a-z0-9-]+)\/page-(\d+)\.webp$/);
    if (!match) return null;
    const [, slug, index] = match;
    const source = registry[slug];
    const number = Number(index);
    const range = source?.ranges?.find(([start, end]) => number >= start && number <= end);
    return {slug, index, source, number: number + (range?.[2] ?? 0), staticPage: source?.ranges && !range};
  }

  let catalogueSelectionRequest;
  document.addEventListener('blinker-catalogue-reference', async event => {
    catalogueSelectionRequest?.abort();
    if (!event.detail) return;
    const {page, ref} = event.detail;
    const article = page.screwArticles?.find(entry => entry.ref === ref);
    const printed = article?.matches.find(entry => entry.number === page.number)?.mark;
    if (printed) {
      const boxes = screwCatalogue.boxes(page.number, printed);
      if (boxes.length) {
        cataloguePrices.showReferenceBoxes(page, ref, boxes);
        return;
      }
    }
    const request = new AbortController();
    catalogueSelectionRequest = request;
    try {
      const pdf = cataloguePdfPage(page.image, await sources());
      if (!pdf?.source || pdf.staticPage || request.signal.aborted) return;
      const {renderPage} = await import(PDF_IMAGE_URL);
      const boxes = await renderPage(pdf.slug, pdf.source, pdf.number, request.signal, ref, {positionsOnly: true});
      if (!request.signal.aborted) cataloguePrices.showReferenceBoxes(page, ref, boxes);
    } catch (error) {
      if (!request.signal.aborted) console.warn('Posição da referência indisponível:', error);
    }
  });

  async function openImage(path, description, promotedRef, promotionPage, catalogueFallback, selectedRef, sparcoModel) {
    clearViewer();
    viewing = new AbortController();
    const { signal } = viewing;
    if (promotionPage?.original) {
      promotionPdf.href = promotionPage.original;
      promotionPdf.hidden = false;
    }
    if (promotedRef) {
      promotionReference.textContent = 'Ref. ' + promotedRef + ' · Em promoção';
      promotionReference.hidden = false;
    }
    if (sparcoModel) {
      promotionReference.textContent = 'Ref. ' + sparcoModel[0];
      promotionReference.hidden = false;
    }
    const visibleRef = sparcoModel?.[0] || promotedRef;
    if (visibleRef) {
      const entry = cataloguePrices.entryFor(visibleRef) || PRODUCTS.find(row => String(row[0]) === visibleRef);
      if (entry) {
        const ai = window.BlinkerProductExplanation.button(visibleRef);
        ai.onclick = () => {
          viewer.close();
          const source = sparcoModel ? cataloguePrices.currentSource() : undefined;
          openExplanation(entry, document.activeElement, source);
        };
        viewerExplanation.append(ai);
        viewerExplanation.hidden = false;
      }
    }
    const table = sparcoModel ? null : cataloguePrices.tableFor(catalogueFallback || path);
    if (table) {
      pricePanel.append(table);
      pvp.hidden = false;
    }
    message.textContent = 'A carregar a imagem em alta resolução…';
    if (!viewer.open) viewer.showModal();
    const match = new URL(path, location.href).pathname.match(/\/catalogs\/([a-z0-9-]+)\/page-(\d+)\.webp$/);
    const image = make('img');
    image.alt = description;
    try {
      if (promotionPage) {
        const { renderPage } = await import(PDF_IMAGE_URL);
        const blob = await renderPage(null, promotionPage.source, promotionPage.number, signal, promotedRef);
        if (signal.aborted) return;
        imageUrl = URL.createObjectURL(blob);
        image.src = imageUrl;
      } else if (match) {
        const {slug, index, source, number, staticPage} = cataloguePdfPage(path, await sources());
        if (!source) {
          image.src = path;
        } else if (staticPage) {
          image.src = `catalogos-hd/${slug}/page-${index}.webp`;
        } else {
          const { renderPage } = await import(PDF_IMAGE_URL);
          const ref = sparcoModel ? undefined : selectedRef || cataloguePrices.referenceFor(path) || promotedRef;
          const blob = await renderPage(slug, source, number, signal, ref);
          if (signal.aborted) return;
          imageUrl = URL.createObjectURL(blob);
          image.src = imageUrl;
        }
      } else {
        image.src = path;
      }
      await image.decode();
      if (signal.aborted) return;
      if (sparcoModel) {
        frame.replaceChildren(sparcoProductImage(image, sparcoModel));
        zoom.disabled = false;
        message.textContent = '';
        return;
      }
      const sparco = sparcoLabels(path);
      const labels = sparco || await cataloguePrices.labels(path, image.naturalWidth, image.naturalHeight);
      if (signal.aborted) return;
      if (labels) {
        const sheet = make('div', sparco ? 'rq-sparco-sheet' : 'rq-catalogue-sheet');
        sheet.append(image, labels);
        frame.replaceChildren(sheet);
      } else {
        frame.replaceChildren(image);
      }
      zoom.disabled = false;
      message.textContent = labels ? cataloguePrices.label : '';
    } catch (error) {
      if (signal.aborted) return;
      console.warn('Erro ao abrir imagem do catálogo:', error);
      if (catalogueFallback) return openImage(catalogueFallback, description, promotedRef, undefined, undefined, selectedRef);
      if (promotionPage) {
        message.textContent = 'Não foi possível carregar a página da promoção.';
        return;
      }
      try {
        const fallback = make('img');
        fallback.alt = description;
        fallback.src = path;
        await fallback.decode();
        if (signal.aborted) return;
        if (sparcoModel) {
          frame.replaceChildren(sparcoProductImage(fallback, sparcoModel));
          zoom.disabled = false;
          message.textContent = 'Imagem normal · alta resolução indisponível.';
          return;
        }
        const sparco = sparcoLabels(path);
        const labels = sparco || await cataloguePrices.labels(path, fallback.naturalWidth, fallback.naturalHeight).catch(() => null);
        if (signal.aborted) return;
        if (labels) {
          const sheet = make('div', sparco ? 'rq-sparco-sheet' : 'rq-catalogue-sheet');
          sheet.append(fallback, labels);
          frame.replaceChildren(sheet);
        } else frame.replaceChildren(fallback);
        zoom.disabled = false;
        message.textContent = 'Imagem normal · alta resolução indisponível.';
      } catch {
        if (!signal.aborted) message.textContent = 'Não foi possível carregar a imagem. Fecha e tenta novamente.';
      }
    }
  }
  window.openBlinkerImage = openImage;
  window.BlinkerRenderLeaflet = async (source, number, signal) => {
    const { renderPage } = await import(PDF_IMAGE_URL);
    return renderPage(null, source, number, signal);
  };

  function pageImage(ref) {
    const media = CATALOG_MEDIA[ref];
    if (!media) return null;
    return media[2] || 'catalogs/' + media[0] + '/page-' + String(media[1]).padStart(4, '0') + '.webp';
  }

  function appendProductThumbnail(container, photo, page) {
    if (typeof photo === 'number') {
      const sprite = make('span', 'rq-sprite');
      sprite.style.backgroundPosition = -48 * (photo % 16) + 'px ' + -48 * Math.floor(photo / 16) + 'px';
      container.append(sprite);
    } else if (photo || page) {
      const image = make('img');
      image.alt = '';
      image.loading = 'lazy';
      image.onerror = () => image.remove();
      image.src = photo || page;
      container.append(image);
    }
  }

  function thumbnail(product, promotedRef) {
    const ref = String(product[0]);
    const photo = photos[ref];
    const page = pageImage(ref);
    const button = control('rq-thumb');
    appendProductThumbnail(button, photo, page);
    const individual = typeof photo === 'string' ? photo : null;
    const full = individual || page;
    if (full) {
      button.setAttribute('aria-label', 'Ver imagem de ' + product[1]);
      button.onclick = () => openImage(full, product[1], promotedRef, undefined, individual && page !== individual ? page : null, ref);
    } else {
      button.disabled = true;
      button.setAttribute('aria-label', 'Sem imagem');
    }
    return button;
  }

  function copyButton(ref, reference) {
    const button = control('rq-copy', 'Copiar');
    button.setAttribute('aria-label', 'Copiar referência ' + ref);
    let reset;
    function say(text) {
      button.textContent = text;
      clearTimeout(reset);
      reset = setTimeout(() => { button.textContent = 'Copiar'; }, 2000);
    }
    function select() {
      const range = document.createRange();
      range.selectNodeContents(reference);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      say('Selecionado');
    }
    button.onclick = () => {
      if (!navigator.clipboard) return select();
      navigator.clipboard.writeText(ref).then(() => say('Copiado'), select);
    };
    return button;
  }

  function promotionPageControl(campaign, page, ref) {
    const packPage = campaign === 'monthly' && window.QUICK_DATA.privateMonthlyPackPages?.[ref];
    if (packPage && (page === packPage || page == null)) {
      const link = make('a', 'rq-chat-source', 'Abrir folheto · pág. ' + packPage);
      link.href = '/api/private-catalogue-pdf?document=monthly&page=' + packPage;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      return link;
    }
    const source = window.QUICK_DATA.promotionLeaflets?.[campaign];
    const leafletUrl = leafletUrls[campaign];
    const original = leafletUrl && Number.isSafeInteger(page) && page > 0
      ? leafletUrl + '&page=' + page : leafletUrl;
    if (source && Number.isSafeInteger(page) && page > 0 && (!source.pages || page <= source.pages)) {
      const title = campaignTitles[campaign] + ' · pág. ' + page;
      const button = control('rq-chat-source', 'Ver promoção · pág. ' + page);
      button.setAttribute('aria-label', 'Ver promoção · ' + title);
      button.onclick = () => openImage(source.url, title, ref, { source, number: page, original });
      return button;
    }
    if (!original) return null;
    const link = make('a', 'rq-chat-source', page ? 'Abrir folheto · pág. ' + page : 'Abrir folheto da promoção');
    link.setAttribute('aria-label', campaignTitles[campaign] + (page ? ' · referência na pág. ' + page : ' · abrir folheto'));
    link.href = original;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }

  function promotionPrice(ref, inSheet = false) {
    const offers = productOffers(ref);
    if (!offers.length) return null;

    const price = make('div', 'rq-price rq-price-promotion');
    const header = make('div', 'rq-promotion-header');
    if (inSheet) header.append(make('span', 'rq-promotion-label', 'Em promoção'));
    header.append(make('span', 'rq-promotion-tax', 'IVA não indicado no folheto'));
    price.append(header);
    const normal = make('div', 'rq-promotion-list-price', 'A consultar PVP por embalagem…');
    price.append(normal);
    applyTariff(normal, ref);

    for (const { campaign, tiers: priceTiers, contents, pages } of offers) {
      const group = make('div', 'rq-promotion-group');
      if (offers.length > 1) group.append(make('strong', 'rq-promotion-campaign', campaignTitles[campaign]));
      const tiers = make('ul', 'rq-promotion-tiers');
      for (const { cents, condition, perUnit, pack, quantity, total } of priceTiers) {
        const tier = make('li', 'rq-promotion-tier');
        const amount = make('div', 'rq-promotion-value');
        amount.append(make('strong', 'rq-promotion-amount', cents ? euros.format((total ?? cents) / 100) : 'Oferta'));
        if (cents && pack) {
          amount.append(make('span', 'rq-promotion-basis', 'por pack' + (quantity ? ' de ' + quantity + ' un.' : '')));
        } else if (total != null && quantity) {
          amount.append(make('span', 'rq-promotion-basis', quantity + ' un. · ' + euros.format(cents / 100) + '/un.'));
        } else if (cents) {
          amount.append(make('span', 'rq-promotion-basis', perUnit ? 'por unidade · total sob consulta' : 'quantidade sob consulta'));
        }
        tier.append(amount);
        if (condition) tier.append(make('span', 'rq-promotion-condition', condition));
        tiers.append(tier);
      }
      group.append(tiers);
      if (contents && (campaign === 'volume' || inSheet)) {
        group.append(make('p', 'rq-promotion-condition', contents));
      }
      for (const page of pages.length ? pages : [undefined]) {
        const leafletControl = promotionPageControl(campaign, page, ref);
        if (leafletControl) group.append(leafletControl);
      }
      price.append(group);
    }
    return price;
  }

  let tariffPromise, loadedTariff;
  function tariffRows() {
    return tariffPromise ||= fetch('/data/prices-2026-11-11.json', {credentials: 'same-origin'})
      .then(response => { if (!response.ok) throw new Error('Tarifa indisponível'); return response.json(); })
      .then(data => loadedTariff = new Map(data.rows.map(row => [String(row[0]), row])))
      .catch(() => { tariffPromise = undefined; return null; });
  }
  const screwCatalogue = window.BlinkerScrewCatalogue;
  const screwPanel = make('section', 'rq-screw-panel');
  screwPanel.id = 'rq-screw-panel';
  screwPanel.hidden = true;
  screwPanel.setAttribute('aria-labelledby', 'rq-screw-title');
  const screwTitle = make('h2', '', 'Encontrar parafuso');
  screwTitle.id = 'rq-screw-title';
  const screwSections = make('div', 'rq-screw-sections');
  screwSections.setAttribute('role', 'group');
  screwSections.setAttribute('aria-label', 'Secções de Parafusos');
  const screwFilters = make('details', 'rq-screw-filters');
  screwFilters.id = 'rq-screw-filters';
  const screwFilterGrid = make('div', 'rq-screw-filter-grid');
  screwFilters.append(make('summary', '', 'Filtros de medida e tipo'), screwFilterGrid);
  const screwStatus = make('p', 'price-hint');
  screwStatus.setAttribute('role', 'status');
  const screwResults = make('ul', 'rq-screw-results');
  const screwMore = control('secondary', 'Ver mais variantes');
  const screwRetry = control('secondary', 'Voltar a carregar a tarifa');
  const screwClear = control('secondary', 'Limpar filtros');
  const screwsPageSize = 12;
  const screwFilterValues = new Map();
  let screwSection = -1, screwLimit = screwsPageSize, screwArticles, screwLoading, screwFailed;

  const screwSectionButtons = [['Todas as secções', 1], ...screwCatalogue.sections].map(([label, page], index) => {
    const button = control('rq-chip', label);
    button.onclick = () => {
      if (screwSection === index - 1) return;
      setScrewSection(index - 1);
      const current = cataloguePrices.currentSource();
      const tocIndex = screwSection < 0 ? undefined : screwSection;
      const start = tocIndex == null && current?.slug === screwCatalogue.slug ? current.page : page;
      window.openCatalogPage(screwCatalogue.slug, start, undefined, { tocIndex });
    };
    return button;
  });
  const screwFields = [
    ['diameter', 'Diâmetro (mm)'], ['length', 'Comprimento (mm)'], ['pitch', 'Passo (mm)'],
    ['grade', 'Classe'], ['finish', 'Acabamento'], ['head', 'Cabeça'], ['tip', 'Ponta'], ['drilling', 'Furo prévio'],
  ];
  const screwSelects = new Map(screwFields.map(([key, label]) => {
    const field = make('label', '', label);
    const select = make('select');
    select.setAttribute('aria-label', label);
    select.onchange = () => {
      if (select.value) screwFilterValues.set(key, select.value);
      else screwFilterValues.delete(key);
      screwLimit = screwsPageSize;
      renderScrews();
    };
    field.append(select);
    screwFilterGrid.append(field);
    return [key, {field, select}];
  }));
  screwFilterGrid.append(screwClear);
  screwClear.onclick = () => {
    screwFilterValues.clear();
    screwLimit = screwsPageSize;
    renderScrews();
  };
  screwMore.onclick = () => {
    screwLimit += screwsPageSize;
    renderScrews();
  };
  screwRetry.onclick = () => {
    screwFailed = false;
    renderScrews();
  };
  screwSections.append(...screwSectionButtons);
  screwPanel.append(screwTitle, screwSections, screwFilters, screwStatus, screwResults, screwMore, screwRetry);
  document.getElementById('catalog-page-title').after(screwPanel);

  function setScrewSection(index) {
    if (screwSection === index) return;
    screwSection = index;
    screwFilterValues.clear();
    screwLimit = screwsPageSize;
    renderScrews();
  }

  function syncScrewSection(start) {
    if (catalogueScope?.slug !== screwCatalogue.slug) return;
    setScrewSection(screwCatalogue.sections.findIndex(([, page]) => page === start));
  }

  document.getElementById('catalog-section').addEventListener('change', event => {
    syncScrewSection(Number(event.target.value));
  });
  document.addEventListener('blinker-catalogue-prices', ({ detail }) => {
    if (detail.slug === screwCatalogue.slug) syncScrewSection(detail.screwSectionStart);
  });

  const screwSourceSlugs = new Set([
    'auto-geral', 'auto-pequeno-material', 'manutencao-geral', 'manutencao-pequeno-material',
  ]);
  const screwSourceDialog = make('dialog', 'rq-catalogue-product-dialog');
  screwSourceDialog.setAttribute('aria-labelledby', 'rq-screw-source-title');
  document.body.append(screwSourceDialog);

  async function openScrewPage(slug, page, ref, selection) {
    await window.openCatalogPage(slug, page, ref, selection);
    const current = cataloguePrices.currentSource();
    if (current?.slug !== slug || current.page !== page) return;
    const image = document.getElementById('catalog-zoom');
    image.focus({preventScroll: true});
    image.scrollIntoView({block: 'start'});
  }

  function openScrewReference(product, trigger) {
    const [ref] = product;
    const destinations = referenceSources(ref).filter(({slug}) => screwSourceSlugs.has(slug));
    if (!destinations.length) {
      openProduct(product, trigger);
      return;
    }
    const open = ({slug, page}) => openScrewPage(slug, page, ref);
    if (destinations.length === 1) {
      open(destinations[0]);
      return;
    }

    const title = make('h2', '', 'Escolher catálogo · Ref. ' + ref);
    title.id = 'rq-screw-source-title';
    const close = control('rq-catalogue-product-close', 'Fechar');
    close.onclick = () => screwSourceDialog.close();
    const options = make('div', 'rq-product-sources');
    for (const destination of destinations) {
      const button = control('rq-chat-source', destination.name + ' · pág. ' + destination.page);
      button.onclick = () => {
        screwSourceDialog.close();
        open(destination);
      };
      options.append(button);
    }
    screwSourceDialog.replaceChildren(close, title, options);
    screwSourceDialog.showModal();
    options.firstElementChild.focus();
  }

  function renderScrewVariant(article) {
    const { ref, name, row, matches } = article;
    const variant = make('li', 'rq-screw-variant');
    const heading = make('div', 'rq-screw-variant-heading');
    const source = matches.find(page => page.section === screwSection) || matches[0];
    const product = [ref, name];
    const sheet = make('a', 'rq-catalogue-product-link', ref);
    sheet.href = '#ficha/' + encodeURIComponent(ref);
    sheet.addEventListener('click', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      openScrewReference(product, sheet);
    });
    const ai = explanation.button(ref);
    ai.onclick = () => openExplanation(product, ai, { slug: screwCatalogue.slug, page: source.number, screw: article });
    heading.append(sheet, ai, make('strong', '', name));
    variant.append(heading);
    const technical = screwCatalogue.specifications(article);
    if (technical.length) variant.append(make('p', 'price-hint', technical.join(' · ')));
    const prices = cataloguePrices.packagingPrices(row[2], row[4]);
    const pricing = make('div', 'rq-screw-pricing');
    if (typeof prices !== 'string') pricing.append(make('span', '', cataloguePrices.label));
    pricing.append(prices);
    variant.append(pricing);
    const links = make('div', 'rq-screw-links');
    for (const page of matches.filter(item => screwSection < 0 || item.section === screwSection)) {
      const open = control('secondary', 'Ver no catálogo · p. ' + page.number);
      open.onclick = () => {
        const tocIndex = screwSection < 0 ? undefined : screwSection;
        return openScrewPage(screwCatalogue.slug, page.number, ref, { tocIndex });
      };
      links.append(open);
    }
    variant.append(links);
    return variant;
  }

  function renderScrews() {
    screwSectionButtons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === screwSection + 1)));
    screwRetry.hidden = !screwFailed;
    screwMore.hidden = true;
    if (!screwArticles) {
      screwStatus.textContent = screwFailed ? 'Não foi possível carregar a tarifa. Podes consultar as secções no catálogo.'
        : 'A carregar as referências e as embalagens…';
      screwFilterGrid.hidden = true;
      if (!screwLoading && !screwFailed) {
        screwLoading = tariffRows().then(rows => {
          screwArticles = rows && screwCatalogue.indexTariff(rows);
          screwFailed = !screwArticles;
          screwLoading = undefined;
          if (!screwPanel.hidden) renderScrews();
        });
      }
      return;
    }
    screwFilterGrid.hidden = false;
    const query = input.value.trim();
    const inScope = screwArticles.filter(article => (screwSection < 0 || article.matches.some(page => page.section === screwSection))
      && screwCatalogue.matchQuery(article, query));
    const filters = [...screwFilterValues];
    for (const [key, {field, select}] of screwSelects) {
      const fieldFilters = filters.filter(([name]) => name !== key);
      const values = new Set(inScope.filter(article => fieldFilters.every(([name, value]) => article[name] === value))
        .map(article => article[key]).filter(Boolean));
      const selectedValue = screwFilterValues.get(key) || '';
      if (selectedValue) values.add(selectedValue);
      const choices = [...values].sort((a, b) => a.localeCompare(b, 'pt-PT', {numeric: true}));
      select.replaceChildren(new Option('Todos', ''), ...choices.map(value => new Option(value.replace('.', ','), value)));
      select.value = selectedValue;
      field.hidden = !choices.length;
    }
    screwClear.hidden = !filters.length;
    if (!query && !filters.length) {
      const section = screwCatalogue.sections[screwSection];
      screwStatus.textContent = !section ? 'Pesquisa na barra por referência, norma, medida ou aplicação.'
        : section[1] === section[2] ? 'Esta secção tem uma página.'
        : 'Páginas ' + section[1] + '–' + section[2] + ' · Desliza na imagem para folhear esta secção.';
      screwResults.replaceChildren();
      return;
    }
    const matches = inScope.filter(article => filters.every(([key, value]) => article[key] === value));
    const exact = matches.findIndex(article => article.ref === query);
    if (exact > 0) matches.unshift(...matches.splice(exact, 1));
    screwStatus.textContent = matches.length === 0 ? 'Sem variantes para esta pesquisa e estes filtros.'
      : matches.length === 1 ? '1 variante' : quantities.format(matches.length) + ' variantes';
    screwResults.replaceChildren(...matches.slice(0, screwLimit).map(renderScrewVariant));
    screwMore.hidden = matches.length <= screwLimit;
  }

  function regularAmounts(ref) {
    const row = loadedTariff?.get(String(ref));
    return row && cataloguePrices.packagingAmounts(row[2], row[4]);
  }

  function applyTariff(node, ref) {
    tariffRows().then(rows => {
      if (!node.isConnected) return;
      const row = rows?.get(String(ref));
      if (!row) {
        node.textContent = rows ? 'Sob consulta' : 'Embalagem sob consulta';
        return;
      }
      const prices = cataloguePrices.packagingPrices(row[2], row[4], true);
      node.replaceChildren(prices);
      if (typeof prices !== 'string') node.prepend(make('span', 'rq-promotion-list-price', cataloguePrices.label));
    });
  }

  const productHashPrefix = '#ficha/';
  const closeLegacyProduct = closeModal;
  let activeProduct, returnToResults, productLinkNotice, closingProduct, preferredExplanationPage;
  const explanation = window.BlinkerProductExplanation;

  async function fillProductPhoto(frame, ref, description, photo) {
    const article = sparcoArticle(ref);
    const source = (catalogueSources.refs[ref] || [])[0];
    const image = make('img');
    image.alt = description;
    image.onerror = () => frame.remove();
    if (typeof photo === 'string') {
      image.onerror = () => {
        image.remove();
        if (frame.isConnected) fillProductPhoto(frame, ref, description, undefined);
      };
      frame.append(image);
      image.src = photo;
      return;
    }
    if (article) {
      const path = 'catalogs/calcado-sparco/page-' + String(article.page).padStart(4, '0') + '.webp';
      const model = sparcoModels(path)?.find(([code]) => code === article.code);
      if (model) {
        image.onerror = () => {
          image.remove();
          if (frame.isConnected) frame.remove();
        };
        image.onload = () => {
          if (frame.isConnected) frame.replaceChildren(sparcoProductImage(image, model));
        };
        image.src = path;
        return;
      }
    }
    if (source) {
      const [id, page] = source;
      const [slug, name] = catalogueSources.names[id];
      const record = await catalogueDocumentPage({ slug, page }, ref).catch(() => null);
      if (!frame.isConnected) return;
      if (record) {
        image.alt = 'Página do catálogo com a referência ' + ref;
        frame.append(image, make('figcaption', 'muted', name + ' · pág. ' + page));
        image.src = record.image || 'catalogs/' + slug + '/page-' + String(page).padStart(4, '0') + '.webp';
        return;
      }
    }
    if (typeof photo === 'number') {
      const sprite = make('span', 'rq-sprite');
      sprite.setAttribute('role', 'img');
      sprite.setAttribute('aria-label', description);
      sprite.style.backgroundPosition = -48 * (photo % 16) + 'px ' + -48 * Math.floor(photo / 16) + 'px';
      frame.append(sprite);
      return;
    }
    frame.remove();
  }

  function placeProductPhoto(heading, [reference, description]) {
    const ref = String(reference);
    const sheet = heading.parentElement;
    const photo = photos[ref];
    const existing = sheet.querySelector('.tech-photo')
      || (typeof photo !== 'string' && sheet.querySelector('#product-catalog-text')?.parentElement);

    if (existing) {
      existing.classList.add('rq-product-photo');
      existing.querySelector('img').loading = 'eager';
      heading.after(existing);
      return;
    }

    const frame = make('figure', 'rq-product-photo');
    heading.after(frame);
    fillProductPhoto(frame, ref, description || ref, photo);
  }

  const detailWithDocuments = detail;
  detail = function (ref) {
    detailWithDocuments(ref);
    const heading = document.querySelector('#modal .dialog h3');
    const product = PRODUCTS.find(row => String(row[0]) === String(ref));
    if (!heading || !product) return;
    explanation.attach(heading, product, preferredExplanationPage);
    placeProductPhoto(heading, product);
  };

  function referenceFromHash(hash) {
    if (!hash.startsWith(productHashPrefix)) return undefined;
    try {
      return decodeURIComponent(hash.slice(productHashPrefix.length));
    } catch {
      return '';
    }
  }

  function showProduct(product) {
    input.blur();
    detail(product[0]);
    const heading = document.querySelector('#modal .dialog h3');
    if (!heading) return;
    const photo = heading.nextElementSibling;
    const anchor = photo?.classList.contains('rq-product-photo') ? photo : heading;
    const offer = promotionPrice(String(product[0]), true);
    if (offer) anchor.after(offer);
    else {
      const amount = make('div', 'rq-price', 'PVP por embalagem · a consultar tarifa…');
      anchor.after(amount);
      applyTariff(amount, product[0]);
    }
    const gio = make('a', 'rq-gio-link', 'Adicionar ao GIO');
    gio.href = '/gio.html?ref=' + encodeURIComponent(product[0]);
    anchor.after(gio);
    const photoNavigation = returnToResults?.photoNavigation;
    if (photoNavigation) {
      const close = document.querySelector('#modal .dialog button[onclick="closeModal()"]');
      if (close) {
        close.textContent = 'Voltar aos resultados';
        const home = control('rq-photo-product-home', 'Página principal');
        home.onclick = () => {
          returnToResults.photoNavigation = {...photoNavigation,onReturn:photoNavigation.onHome};
          window.closeModal();
        };
        close.after(home);
      }
    }
    document.querySelector('#modal .dialog button')?.focus({ preventScroll: true });
  }

  function restoreProductSearch() {
    if (!returnToResults) return;
    const { trigger, x, y, photoNavigation } = returnToResults;
    returnToResults = undefined;
    if (photoNavigation?.onReturn) { photoNavigation.onReturn(); return; }
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    else input.focus({ preventScroll: true });
    window.scrollTo(x, y);
  }

  function clearProductLocation() {
    const state = { ...history.state };
    delete state.blinkerProduct;
    history.replaceState(state, '', location.pathname + location.search);
  }

  const catalogueProduct = make('dialog', 'rq-catalogue-product-dialog');
  catalogueProduct.setAttribute('aria-label', 'Ficha do produto');
  document.body.append(catalogueProduct);
  catalogueProduct.addEventListener('cancel', event => {
    event.preventDefault();
    window.closeModal();
  });

  function showCatalogueProduct([ref, description]) {
    const close = control('rq-catalogue-product-close', 'Fechar ✕');
    close.onclick = () => window.closeModal();
    const documentPanel = make('section', 'global-document-sheet');
    const heading = make('h2', '', description || ref);
    catalogueProduct.replaceChildren(close, heading, documentPanel);
    explanation.attach(heading, [ref, description], preferredExplanationPage);
    placeProductPhoto(heading, [ref, description]);
    if (!catalogueProduct.open) catalogueProduct.showModal();
    if (typeof renderProductDocument === 'function') {
      renderProductDocument(documentPanel, ref, false).catch(() => {
        documentPanel.textContent = 'Características indisponíveis.';
      });
    } else documentPanel.textContent = 'Características indisponíveis.';
  }

  function followProductLink() {
    const ref = referenceFromHash(location.hash);
    if (ref === activeProduct && ref !== undefined) return;
    productLinkNotice?.remove();
    productLinkNotice = undefined;
    if (ref === undefined) {
      if (activeProduct === undefined) return;
      activeProduct = undefined;
      closingProduct = false;
      if (catalogueProduct.open) catalogueProduct.close();
      else closeLegacyProduct();
      restoreProductSearch();
      return;
    }

    const product = PRODUCTS.find(row => String(row[0]) === ref);
    if (product) {
      activeProduct = ref;
      showProduct(product);
      return;
    }
    const sparco = sparcoArticle(ref);
    const screw = screwArticles?.find(article => article.ref === ref);
    const entry = cataloguePrices.entryFor(ref) || (screw && [screw.ref, screw.name]) || (sparco && [ref, sparco.title])
      || (Object.hasOwn(catalogueSources.refs, ref) && [ref, ref])
      || (catalogueScope?.ranking && salesRanking?.get(ref)?.product);
    if (entry) {
      activeProduct = ref;
      showCatalogueProduct(entry);
      return;
    }
    if (catalogueProduct.open) catalogueProduct.close();
    if (activeProduct !== undefined) closeLegacyProduct();
    activeProduct = undefined;
    productLinkNotice = make('p', 'rq-notice', 'A referência desta ligação não foi encontrada.');
    productLinkNotice.setAttribute('role', 'status');
    bar.after(productLinkNotice);
  }

  function openProduct(product, trigger = document.activeElement, photoNavigation) {
    const ref = String(product[0]);
    if (ref === activeProduct) return;
    returnToResults = { trigger, x: window.scrollX, y: window.scrollY, photoNavigation };
    history.pushState({ ...history.state, blinkerProduct: true }, '', productHashPrefix + encodeURIComponent(ref));
    followProductLink();
  }

  function openExplanation(product, trigger, source) {
    preferredExplanationPage = source;
    try {
      openProduct(product, trigger);
    } finally {
      preferredExplanationPage = undefined;
    }
    const sheet = catalogueProduct.open ? catalogueProduct : productModal;
    sheet.querySelector('.product-ai-button')?.click();
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-catalogue-explanation]');
    if (!button) return;
    const ref = button.dataset.catalogueExplanation;
    const entry = cataloguePrices.entryFor(ref) || PRODUCTS.find(row => String(row[0]) === ref);
    if (!entry) return;
    cataloguePrices.selectReference(ref);
    if (viewer.open) viewer.close();
    const original = [...document.querySelectorAll('#catalog-prices [data-catalogue-explanation]')]
      .find(candidate => candidate.dataset.catalogueExplanation === ref);
    openExplanation(entry, original || button, cataloguePrices.currentSource(ref));
  });

  document.addEventListener('click', event => {
    const link = event.target.closest('[data-catalogue-reference], [data-sparco-product]');
    if (!link || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const ref = link.dataset.sparcoProduct || link.dataset.catalogueReference;
    const entry = cataloguePrices.entryFor(ref);
    if (!entry) return;
    event.preventDefault();
    cataloguePrices.selectReference(ref);
    const path = catalogueImage.getAttribute('src');
    const model = !link.dataset.sparcoProduct && sparcoModels(path)?.find(([code]) => code === ref);
    if (model) {
      openImage(path, 'Calçado Sparco · Ref. ' + ref, undefined, undefined, undefined, undefined, model);
      return;
    }
    if (viewer.open) viewer.close();
    const original = [...document.querySelectorAll('#catalog-prices [data-catalogue-reference]')]
      .find(candidate => candidate.dataset.catalogueReference === ref);
    if (cataloguePrices.currentSource()?.slug === screwCatalogue.slug) {
      openScrewReference(entry, original || link);
    } else openProduct(entry, original || link);
  });

  window.closeModal = (...args) => {
    if (activeProduct === undefined) return closeLegacyProduct(...args);
    if (closingProduct) return;
    if (history.state?.blinkerProduct) {
      closingProduct = true;
      history.back();
    } else {
      clearProductLocation();
      followProductLink();
    }
  };
  const productModal = document.getElementById('modal');
  productModal.addEventListener('click', event => {
    if (activeProduct === undefined) return;
    if (event.target !== productModal && !event.target.closest('button[onclick="closeModal()"]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    window.closeModal();
  }, true);
  new MutationObserver(() => {
    if (activeProduct === undefined || catalogueProduct.open ||
        productModal.querySelector('.dialog')?.getClientRects().length) return;
    // The original reader may empty the modal without changing its attributes.
    if (referenceFromHash(location.hash)) clearProductLocation();
    activeProduct = undefined;
    closingProduct = false;
    restoreProductSearch();
  }).observe(productModal, {
    childList: true,
    attributes: true,
    attributeFilter: ['class', 'style', 'hidden'],
  });

  window.addEventListener('popstate', followProductLink);
  window.addEventListener('hashchange', followProductLink);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || activeProduct === undefined || viewer.open) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    window.closeModal();
  }, true);

  function referenceSources(ref) {
    const entries = (catalogueSources.refs[ref] || []).map(([id, page]) => {
      const [slug, name] = catalogueSources.names[id];
      return { slug, name, page };
    });
    // These references and the distinct product illustrations are documented in
    // the project PDF Veículos Industriais p. 26.
    const abcPage26 = new Set(['016851301','016852403','016852401','016852402','016851201','016851202','016157','016158','016851102','016851001','016851004','01685501','01685502','01685503','01685504']);
    if (abcPage26.has(String(ref))) {
      const existing = entries.findIndex(source=>source.slug==='veiculos-industriais'&&Number(source.page)===26);
      const source = existing >= 0 ? entries.splice(existing,1)[0] : {slug:'veiculos-industriais',name:'Veículos Industriais',page:26};
      entries.unshift(source);
    }
    return entries;
  }

  function productSources(ref) {
    const sources = make('div', 'rq-product-sources');
    sources.append(...referenceSources(ref).map(source => showSource(source, ref)));
    return sources;
  }

  function row(product) {
    const ref = String(product[0]);
    const item = make('li');
    const link = make('a', 'rq-name', product[1]);
    link.href = productHashPrefix + encodeURIComponent(ref);
    link.onclick = event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      openProduct(product, link);
    };
    const reference = make('span', 'rq-ref', ref);
    const offer = promotionPrice(ref);
    const price = offer || make('div', 'rq-price', 'A consultar PVP por embalagem…');
    if (!offer) applyTariff(price, ref);
    const heading = make('div', 'rq-result-heading');
    const rankedSale = catalogueScope?.ranking && salesRanking?.get(ref);
    if (rankedSale) {
      heading.append(make('span', 'rq-sale-position',
        'Posição ' + quantities.format(rankedSale.position) + ' · Quantidade ' + quantities.format(rankedSale.quantity)));
    }
    if (offer) {
      item.classList.add('rq-result-promotion');
      heading.append(make('span', 'rq-promotion-label', 'Em promoção'));
    }
    heading.append(link);
    const line = make('div', 'rq-refline');
    const actions = make('div', 'rq-ref-actions');
    actions.append(copyButton(ref, reference), window.BlinkerCabula.favoriteButton(ref, true));
    const productActions = make('span', 'product-ai-reference');
    const ai = explanation.button(ref);
    ai.onclick = () => openExplanation(product, ai);
    productActions.append(reference, ai);
    line.append(productActions, actions);
    item.append(thumbnail(product, offer ? ref : undefined), heading, line, price);
    const stated = tableLine(ref);
    if (stated) item.append(make('span', 'rq-table', stated));
    const guidedEvidence = guided?.evidence(ref,guidedSelected,guidedScope()) || [];
    if(guidedEvidence.length){
      const evidence = make('div','rq-guided-evidence');
      evidence.append(make('p','',guidedEvidence.map(({label,value})=>label+': '+value).join(' · ')));
      const sources = new Map(guidedEvidence.flatMap(({sources})=>sources.map(source=>[source.slug+':'+source.page,source])));
      for(const source of sources.values()){
        const name = catalogueSources.names.find(([slug])=>slug===source.slug)?.[1] || source.slug;
        const link = showSource({...source,name},ref);
        link.classList.add('rq-guided-source');
        evidence.append(link);
      }
      item.append(evidence);
    }
    const sources = productSources(ref);
    if (sources.hasChildNodes()) item.append(sources);
    return item;
  }

  const alphabetical = make('section', 'rq-area rq-alphabetical');
  alphabetical.id = 'alphabetical-index';
  alphabetical.hidden = true;
  const alphabeticalTitle = make('h1', 'sx-title', 'Índice A–Z');
  alphabeticalTitle.id = 'alphabetical-title';
  alphabeticalTitle.tabIndex = -1;
  alphabetical.setAttribute('aria-labelledby', alphabeticalTitle.id);
  const letters = make('div', 'rq-alphabet');
  letters.setAttribute('role', 'group');
  letters.setAttribute('aria-label', 'Inicial do produto');
  const alphabeticalStatus = make('p', 'rq-status', 'Escolhe a inicial do produto.');
  alphabeticalStatus.setAttribute('role', 'status');
  const alphabeticalResults = make('ul', 'rq-results');
  const alphabeticalMore = control('rq-more', 'Mostrar mais');
  alphabeticalMore.hidden = true;
  alphabetical.append(alphabeticalTitle, letters, alphabeticalStatus, alphabeticalResults, alphabeticalMore);
  area.after(alphabetical);

  alphabetical.addEventListener('rq-index-open', () => {
    const groups = new Map(Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ#').map(letter => [letter, []]));
    const seen = new Set();
    for (const product of PRODUCTS) {
      const [reference, name] = product;
      if (seen.has(reference) || !name?.trim()) continue;
      seen.add(reference);
      const initial = BlinkSearch.normalize(name).match(/[a-z0-9]/)?.[0].toUpperCase();
      (groups.get(initial) || groups.get('#')).push(product);
    }

    const order = new Intl.Collator('pt-PT', { numeric: true, sensitivity: 'base' });
    let activeButton, activeProducts, offset;
    function appendProducts() {
      const items = activeProducts.slice(offset, offset + pageSize).map(row);
      alphabeticalResults.append(...items);
      offset += items.length;
      alphabeticalMore.hidden = offset >= activeProducts.length;
      return items[0];
    }
    for (const [letter, products] of groups) {
      const button = control('', letter);
      if (letter === '#') button.setAttribute('aria-label', 'Números e outros');
      button.setAttribute('aria-pressed', 'false');
      button.disabled = products.length === 0;
      button.onclick = () => {
        if (button === activeButton) return;
        activeButton?.setAttribute('aria-pressed', 'false');
        activeButton = button;
        button.setAttribute('aria-pressed', 'true');
        activeProducts = products.sort((a, b) => order.compare(a[1], b[1]) || order.compare(a[0], b[0]));
        alphabeticalStatus.textContent = products.length === 1
          ? '1 produto' : products.length.toLocaleString('pt-PT') + ' produtos';
        offset = 0;
        alphabeticalResults.replaceChildren();
        appendProducts();
      };
      letters.append(button);
    }
    alphabeticalMore.onclick = () => appendProducts()?.querySelector('.rq-name').focus();
  }, { once: true });

  function chip(text, pressed, action) {
    const button = control('rq-chip', text);
    button.setAttribute('aria-pressed', String(pressed));
    button.onclick = action;
    return button;
  }

  function refine(choices) {
    selected = choices;
    openStep = undefined;
    shown = pageSize;
    salesPage = 1;
    render();
  }

  const quoted = words => words.map(word => '"' + word + '"').join(' e ');
  const activeSelects = () => selects.filter(field => field.value !== field.options[0].value);

  let familyCatalogueKey, subfamilyParent;
  const catalogueFamilyOptions = new Map();
  const subfamilyOptions = new Map();
  const subfamilySources = window.QUICK_DATA.catalogueSubfamilies;
  const familyCatalogues = {
    mg: 'manutencao-geral', auto: 'auto-geral', roupa: 'roupa-2026-2027', carwash: 'car-wash',
  };
  const catalogueByName = new Map(catalogueSources.names.map(([slug, name]) =>
    [BlinkSearch.normalize(name), slug]));
  catalogueByName.set(BlinkSearch.normalize('Manutenção Geral'), 'manutencao-geral');
  catalogueByName.set(BlinkSearch.normalize('Indústria Alimentar I'), 'industria-alimentar');
  const subfamilyProducts = new Set(PRODUCTS.map(([ref]) => ref));

  function selectedCatalogueSlug() {
    const name = FAMILY_DATA.catalogs[catalog.value];
    return (name ? catalogueByName.get(BlinkSearch.normalize(name)) : undefined) || catalogueScope?.slug;
  }

  function normaliseHeading(title) {
    return BlinkSearch.normalize(title.replace(/^\d+\.\s*/, ''));
  }

  function selectedFamilyHeading() {
    // The general filter groups abrasives and brushes under the printed chapter “04. ABRASIVOS”.
    const label = family.value === '04' ? '04. ABRASIVOS' : FAMILY_DATA.labels[family.value];
    return label ? normaliseHeading(label.split(' · ').at(-1)) : '';
  }

  function refreshCatalogueFamilies() {
    const slug = selectedCatalogueSlug();
    const scoped = Boolean(slug || catalogueScope?.campaign || catalog.value);
    const ranking = catalogueScope?.ranking;
    const key = ranking ? (salesRanking ? 'ranking-ready' : 'ranking-loading') : scoped ? slug || '' : null;
    if (key === familyCatalogueKey) return;
    familyCatalogueKey = key;

    const previous = catalogueFamilyOptions.get(family.value);
    const previousSub = subfamilyOptions.get(subfamily.value);
    const heading = selectedFamilyHeading();
    const root = previousSub && previousSub.slug === slug ? previousSub.rootIndex
      : previous && previous.slug === slug ? previous.tocIndex : undefined;
    catalogueFamilyOptions.clear();
    if (ranking) {
      const selectedFamily = family.value;
      const available = new Set();
      for (const ref of salesRanking?.keys() || []) {
        const families = FAMILY_DATA.products[ref]?.f || [];
        for (const code of families.length ? families : ['unclassified']) available.add(code);
      }
      family.replaceChildren(...globalFamilyOptions.filter(option => !option.value || available.has(option.value)));
      family.value = available.has(selectedFamily) ? selectedFamily : '';
      familyLabel.hidden = !available.size;
      return;
    }
    if (!scoped) {
      family.replaceChildren(...globalFamilyOptions);
      family.selectedIndex = 0;
      familyLabel.hidden = false;
      return;
    }

    family.replaceChildren(new Option('Todas as famílias', ''));
    let selected = '';
    for (const [title, page, tocIndex, refs] of window.QUICK_DATA.catalogueFamilies[slug] || []) {
      const value = 'indice:' + tocIndex;
      catalogueFamilyOptions.set(value, { slug, page, tocIndex, refs: new Set(refs) });
      family.append(new Option(title, value));
      if (tocIndex === root || (root == null && !selected && normaliseHeading(title) === heading)) {
        selected = value;
      }
    }
    family.value = selected;
    familyLabel.hidden = !catalogueFamilyOptions.size;
  }

  function refreshSubfamilies() {
    refreshCatalogueFamilies();
    const catalogueName = FAMILY_DATA.catalogs[catalog.value];
    const selectedCatalogue = selectedCatalogueSlug();
    const officialFamily = catalogueFamilyOptions.get(family.value);
    const familyCatalogue = familyCatalogues[family.value.split('-')[0]];
    const parentTitle = selectedFamilyHeading();
    const key = JSON.stringify([family.value, referenceFamily, catalog.value, catalogueScope?.slug,
      catalogueScope?.campaign, catalogueScope?.ranking && Boolean(salesRanking)]);
    if (key === subfamilyParent) return;
    subfamilyParent = key;
    const previous = subfamily.value;
    subfamilyOptions.clear();
    subfamily.replaceChildren(new Option('Todas as subfamílias', ''));
    subfamilyLabel.hidden = true;
    if (catalogueScope?.campaign || (catalogueName && !selectedCatalogue)) return;
    if (!family.value && !referenceFamily && !selectedCatalogue) return;

    const target = selectedCatalogue || familyCatalogue;
    for (const [slug, name] of catalogueSources.names) {
      if (target && slug !== target) continue;
      const groups = new Map();
      for (const [index, [heading, title, references, tocIndex, page, rootIndex]] of subfamilySources[slug].entries()) {
        if (selectedCatalogue && officialFamily && rootIndex !== officialFamily.tocIndex) continue;
        if (!selectedCatalogue && (familyCatalogue || family.value === '04')
          && normaliseHeading(heading) !== parentTitle) continue;
        const refs = references.filter(ref => (catalogueScope?.ranking ? salesRanking?.has(ref) : subfamilyProducts.has(ref))
          && (!referenceFamily || QuickSearch.referenceFamilyCode(ref) === referenceFamily)
          && (selectedCatalogue || QuickSearch.matchesFilters(FAMILY_DATA.products[ref], { family: family.value })));
        if (!selectedCatalogue && !refs.length) continue;
        const value = slug + ':' + index;
        subfamilyOptions.set(value, { slug, page, tocIndex, rootIndex, refs: new Set(refs) });
        const groupKey = selectedCatalogue ? heading : name;
        if (!groups.has(groupKey)) {
          const group = make('optgroup');
          group.label = groupKey;
          groups.set(groupKey, group);
        }
        groups.get(groupKey).append(new Option(selectedCatalogue ? title : title + ' (' + refs.length + ')', value));
      }
      subfamily.append(...groups.values());
    }
    if (subfamilyOptions.has(previous)) subfamily.value = previous;
    subfamilyLabel.hidden = !subfamilyOptions.size;
  }

  function openSelectedCatalogueSection() {
    if (catalogueScope?.ranking) {
      restart();
      return;
    }
    refreshSubfamilies();
    const sub = subfamilyOptions.get(subfamily.value);
    if (sub) {
      const parent = 'indice:' + sub.rootIndex;
      if (selectedCatalogueSlug() === sub.slug && catalogueFamilyOptions.has(parent)) family.value = parent;
      window.openCatalogPage(sub.slug, sub.page, undefined, { tocIndex: sub.tocIndex });
      return;
    }
    const officialFamily = catalogueFamilyOptions.get(family.value);
    if (officialFamily) {
      const { slug, page, tocIndex } = officialFamily;
      window.openCatalogPage(slug, page, undefined, { tocIndex });
      return;
    }
    const wanted = selectedFamilyHeading();
    if (wanted && !selectedCatalogueSlug() && !catalogueScope?.campaign) {
      const headings = window.QUICK_DATA.catalogueReadingHeadings;
      const current = selectedCatalogueSlug();
      const source = familyCatalogues[family.value.split('-')[0]];
      // Prefer the open catalogue, then the family’s source when the heading is missing there.
      for (const slug of new Set([current, source, ...Object.keys(headings)])) {
        const heading = headings[slug]?.find(([title]) => normaliseHeading(title) === wanted);
        if (!heading) continue;
        if (catalog.value && slug !== current) catalog.selectedIndex = 0;
        const [, page, tocIndex] = heading;
        window.openCatalogPage(slug, page, undefined, { tocIndex });
        return;
      }
    }
    if (readingCatalogueFilter && catalogueScope?.slug && !family.value && !subfamily.value) {
      window.openCatalogPage(selectedCatalogueSlug(), 1, undefined, {});
      return;
    }
    readingCatalogueFilter = false;
    restart();
  }

  function setReferenceFamily(code) {
    referenceFamily = code;
    previous = submittedQuestion = activeAnswer = undefined;
    input.placeholder = code ? 'Completar referência' : searchPlaceholder;
    input.setAttribute('aria-label', code ? 'Pesquisar por referência ou nome na família ' + code : searchLabel);
    familyLock.hidden = !code;
    familyLock.textContent = code || '';
    if (code) {
      familyLock.title = 'Remover filtro da família ' + code;
      familyLock.setAttribute('aria-label', familyLock.title);
    }
  }

  function availableFamilyCode(text) {
    if (catalogueScope?.ranking && salesRanking?.has(text)) return false;
    return !referenceFamily && /^\d{3}$/.test(text) && referenceFamilies().has(text);
  }

  function lockFamily(code) {
    setReferenceFamily(code);
    input.value = '';
    showFilters(false);
    restart();
    input.focus();
  }

  function renderSalesPage(results) {
    const groups = new Map();
    for (const product of results) {
      const { page } = salesRanking.get(String(product[0]));
      if (!groups.has(page)) groups.set(page, []);
      groups.get(page).push(product);
    }
    const pages = [...groups.keys()].sort((a, b) => a - b);
    salesPageCount = pages.length;
    salesReader.hidden = !salesPageCount;
    if (!salesPageCount) {
      list.replaceChildren();
      return;
    }
    if (pages.join(',') !== salesPagePicker.dataset.pages) {
      salesPagePicker.dataset.pages = pages.join(',');
      salesPagePicker.replaceChildren(...pages.map((number, index) =>
        new Option(String(number), String(index + 1))));
    }
    salesPage = Math.max(1, Math.min(salesPage, salesPageCount));
    salesPagePicker.value = String(salesPage);
    salesPrevious.disabled = salesPage <= 1;
    salesNext.disabled = salesPage >= salesPageCount;
    const number = pages[salesPage - 1];
    salesPageStatus.textContent = 'Página ' + number + ' de ' + salesPdfPages;
    salesImage.setAttribute('aria-label', 'Abrir página ' + number + ' do PDF');
    list.replaceChildren(...groups.get(number).map(row));
    showSalesPdfPage(number);
    document.dispatchEvent(new Event('rq-sales-page'));
  }

  function renderGuided(base) {
    if(!guided){guidedPanel.hidden=true;return;}
    const summary=guided.facets(base,guidedSelected,guidedScope());
    guidedPanel.hidden=!summary.groups.length&&!guidedSelected.size;
    guidedClear.hidden=!guidedSelected.size;
    if(guidedPanel.hidden)return;
    guidedNote.textContent=summary.covered.toLocaleString('pt-PT')+' de '+summary.total.toLocaleString('pt-PT')
      +' resultado(s) com características documentadas. Os filtros só incluem valores confirmados.';
    const count=Math.max(4,guidedSelected.size);
    const shownGroups=guidedExpanded?summary.groups:summary.groups.slice(0,count);
    guidedMore.hidden=summary.groups.length<=count;
    guidedMore.textContent=guidedExpanded?'Mostrar menos':'Mais características ('+(summary.groups.length-count)+')';
    guidedMore.setAttribute('aria-expanded',String(guidedExpanded));
    guidedFields.replaceChildren(...shownGroups.map(group=>{
      const label=make('label','rq-guided-field');
      label.append(make('span','',group.label));
      const select=make('select');
      select.dataset.field=group.field;
      select.append(new Option('Todas', ''));
      for(const option of group.values){
        select.append(new Option(option.label+' ('+option.count+')',option.value));
      }
      const selectedValue=guidedSelected.get(group.field);
      if(selectedValue&&!group.values.some(option=>option.value===selectedValue))
        select.append(new Option(selectedValue+' (0)',selectedValue));
      select.value=selectedValue||'';
      label.classList.toggle('rq-guided-selected',Boolean(selectedValue));
      select.onchange=()=>{
        if(select.value)guidedSelected.set(group.field,select.value);
        else guidedSelected.delete(group.field);
        shown=pageSize;salesPage=1;render();
        [...guidedFields.querySelectorAll('select')].find(field=>field.dataset.field===group.field)?.focus({preventScroll:true});
      };
      label.append(select);return label;
    }));
  }

  let sortingTariff;
  function render() {
    if (found?.results.length && !loadedTariff && !sortingTariff && ['low', 'high'].includes(sort.value)) {
      sortingTariff = tariffRows().then(rows => {
        sortingTariff = undefined;
        if (rows && ['low', 'high'].includes(sort.value)) render();
      });
    }
    const asked = input.value.trim();
    const leafletUrl = leafletUrls[activeCampaign()];
    leaflet.hidden = !leafletUrl;
    if (leafletUrl) leaflet.href = leafletUrl;
    const inSalesRanking = Boolean(catalogueScope?.ranking);
    const filtered = Boolean(inSalesRanking || activeCampaign() || referenceFamily || family.value || subfamily.value || catalog.value);
    retrySales.hidden = !(inSalesRanking && salesLoadError);
    const base=found?QuickSearch.applyFacets(found.results,selected,described):[];
    const matched=guided?guided.apply(base,guidedSelected,guidedScope()):base;
    const results=QuickSearch.sortByPrice(matched,sort.value,displayedPrice);
    renderGuided(base);

    const messages = [];
    if (found?.ignored.length) messages.push('Sem resultados para tudo. A mostrar sem ' + quoted(found.ignored) + '.');
    if (found?.corrected.length) {
      messages.push('A mostrar resultados para ' + quoted(found.corrected.map(c => c.to)) + '.');
    }
    for (const guess of found?.similar || []) {
      messages.push('Não encontrámos ' + quoted([guess.from]) + '. A mostrar palavras parecidas: '
        + guess.options.map(word => '"' + word + '"').join(' ou ') + '.');
    }
    notice.textContent = messages.join(' ');
    notice.hidden = !messages.length;

    status.classList.toggle('sx-sr', inSalesRanking && results.length > 0);
    if (inSalesRanking && !salesRanking) {
      status.textContent = salesLoadError ? 'Não foi possível carregar o ranking.' : 'A carregar o ranking…';
    } else if (search || inSalesRanking) {
      status.textContent = !asked && !filtered ? 'Escreve o que procuras.'
        : !results.length ? 'Sem resultados.'
        : results.length === 1 ? '1 resultado' : results.length.toLocaleString('pt-PT') + ' resultados';
    }

    const active = activeSelects();
    const filterCount = active.length + Number(Boolean(referenceFamily)) + guidedSelected.size;
    filtersButton.textContent = filterCount ? 'Filtros (' + filterCount + ')' : 'Filtros';
    chips.replaceChildren(
      ...active.map(field => {
        const label = field.selectedOptions[0].textContent.replace(/ \(\d+\)$/, '');
        return chip(label + ' ✕', true, () => {
          field.selectedIndex = 0;
          if (field === family || field === subfamily || field === catalog) openSelectedCatalogueSection();
          else restart();
        });
      }),
      ...selected.map(choice => chip(choice.label + ' ✕', true,
        () => refine(selected.filter(other => other !== choice)))),
    );
    if (availableFamilyCode(asked)) {
      const fix = control('rq-chip', 'Fixar família ' + asked);
      fix.onclick = () => lockFamily(asked);
      chips.prepend(fix);
    }
    // One button per step that can still divide the results; it opens that step's options.
    const steps = QuickSearch.facets(results, described);
    for (const step of steps) {
      const open = step.group === openStep;
      const fromName = !['kind','type','section','table'].includes(step.group) && !step.group.startsWith('column:');
      const button = control('rq-step', (fromName?'Nome: ':'') + step.label + ' (' + step.values.length + ') ' + (open ? '▴' : '▾'));
      button.dataset.step = step.group;
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-controls', options.id);
      button.onclick = () => {
        openStep = open ? undefined : step.group;
        render();
        chips.querySelector('[data-step="' + step.group + '"]')?.focus({ preventScroll: true });
      };
      chips.append(button);
    }
    const current = steps.find(step => step.group === openStep);
    options.hidden = !current;
    options.setAttribute('aria-label', current ? current.label : '');
    options.replaceChildren(...(current?.values || []).map(option => chip(
      option.label + ' (' + option.count + ')', false,
      () => refine([...selected, { group: current.group, value: option.value, label: option.label }]))));
    if (inSalesRanking) {
      renderSalesPage(results);
      more.hidden = true;
    } else {
      salesReader.hidden = true;
      salesPageRequest?.controller.abort();
      salesPageRequest = undefined;
      list.replaceChildren(...results.slice(0, shown).map(row));
      more.hidden = results.length <= shown;
    }
  }

  function run() {
    clearTimeout(timer);
    wiperFinder?.update(catalogueScope?.campaign||catalogueScope?.ranking?'outro':selectedCatalogueSlug(),input.value,referenceFamily);
    if (catalogueScope?.slug === screwCatalogue.slug) {
      clear.hidden = !input.value;
      renderScrews();
      return;
    }
    refreshSubfamilies();
    const text = input.value.trim();
    clear.hidden = !input.value;
    const inSalesRanking = Boolean(catalogueScope?.ranking);
    const asking = !inSalesRanking && !QuickSearch.promotionQuery(text) && CatalogueChat.isQuestion(BlinkSearch.normalize, text, previous);
    const submitted = asking && text === submittedQuestion;
    const { slug, id, campaign } = catalogueScope || {};
    const inCatalogue = campaign ? product => Object.hasOwn(campaigns[campaign], product[0]) : slug ? product => {
      if (id == null) return slug === '1hourtec' && hourtec.has(String(product[0]));
      return QuickSearch.matchesFilters(FAMILY_DATA.products[product[0]], { catalog: id });
    } : undefined;
    const familyRefs = catalogueFamilyOptions.get(family.value)?.refs;
    const subfamilyRefs = subfamilyOptions.get(subfamily.value)?.refs;
    const indexRefs = subfamilyRefs || familyRefs;
    const filters = { family: familyRefs ? '' : family.value, catalog: indexRefs ? '' : catalog.value };
    const accept = campaign || (inCatalogue && text) || referenceFamily || filters.family || filters.catalog || indexRefs
      ? product => (indexRefs ? indexRefs.has(product[0]) : !inCatalogue || inCatalogue(product))
        && (!referenceFamily || QuickSearch.referenceFamilyCode(product[0]) === referenceFamily)
        && QuickSearch.matchesFilters(FAMILY_DATA.products[product[0]], filters)
      : undefined;
    if (submitted && search && text !== activeAnswer?.text) {
      answerQuestion(text, referenceFamily || indexRefs ? accept : inCatalogue, slug);
    }
    const result = submitted && text === activeAnswer?.text ? activeAnswer : undefined;
    answerPanel.hidden = !result;
    questionHint.hidden = !asking || submitted;
    productResults.hidden = asking && !result;
    chips.hidden = productResults.hidden;
    if (productResults.hidden) {
      options.hidden = true;
    }
    if (productResults.hidden) return;
    if (inSalesRanking) {
      const blank = { results: [], ignored: [], corrected: [] };
      const exactReference = text && salesRanking?.get(BlinkSearch.compactReference(text).toUpperCase());
      if (!salesRanking) found = blank;
      else if (exactReference) {
        found = { ...blank, results: [exactReference.product].filter(product => !accept || accept(product)) };
      } else if (text) {
        found = salesSearch(text, accept);
        found.results.sort((a, b) => salesRanking.get(String(a[0])).position - salesRanking.get(String(b[0])).position);
      } else {
        const products = [...salesRanking.values()].map(entry => entry.product);
        found = { ...blank, results: accept ? products.filter(accept) : products };
      }
      render();
      return;
    }
    if (!search) return;
    found = result
      ? { results: accept ? result.entries.filter(accept) : result.entries, ignored: [], corrected: [] }
      : searchProducts(text, accept);
    render();
  }

  function searchProducts(text, accept) {
    if (!referenceFamily || !/^\d[\d\s]*$/.test(text)) return search(text, accept);

    const digits = BlinkSearch.compactReference(text);
    const lookup = reference => search(reference, product => accept(product)
      && BlinkSearch.compactReference(product[0]).startsWith(reference));
    const combined = lookup(referenceFamily + digits);
    if (combined.results.length || !digits.startsWith(referenceFamily) || digits === referenceFamily) return combined;
    return lookup(digits);
  }

  function submitSearch() {
    const text = input.value.trim();
    if (catalogueScope?.slug === screwCatalogue.slug) {
      restart();
      input.blur();
      return;
    }
    if (availableFamilyCode(text)) return lockFamily(text);
    const asking = !catalogueScope?.ranking && !QuickSearch.promotionQuery(text) && CatalogueChat.isQuestion(BlinkSearch.normalize, text, previous);
    submittedQuestion = asking ? text : undefined;
    activeAnswer = undefined;
    showFilters(false);
    restart();
    if (!asking && text && search) {
      previous = found.results.length === 1 ? { entries: found.results } : undefined;
    }
    input.blur();
  }
  // A new search starts from the first page, without the previous refinements.
  function restart() {
    selected = [];
    guidedSelected.clear();
    guidedExpanded=false;
    openStep = undefined;
    shown = pageSize;
    salesPage = 1;
    run();
    if (!search) render();
    // The page frame switches between the catalogue covers and the results.
    const active = catalogueScope?.slug !== screwCatalogue.slug && Boolean(catalogueContext?.campaign || catalogueContext?.ranking || input.value.trim()
      || (!readingCatalogueFilter && (referenceFamily || family.value || subfamily.value || catalog.value)));
    document.dispatchEvent(new CustomEvent('rq-change', { detail: { active } }));
  }

  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const spokenDigits = new Map([
    ['zero', '0'], ['um', '1'], ['uma', '1'], ['dois', '2'], ['duas', '2'],
    ['três', '3'], ['tres', '3'], ['quatro', '4'], ['cinco', '5'], ['seis', '6'],
    ['sete', '7'], ['oito', '8'], ['nove', '9'],
  ]);
  function voiceQuery(transcript) {
    const words = transcript.toLocaleLowerCase('pt-PT').replace(/[.!?]+$/, '').split(/\s+/);
    const digits = words.map(word => /^\d+$/.test(word) ? word : spokenDigits.get(word));
    const reference = digits.join('');
    return digits.every(Boolean) && (referenceFamily || reference.length >= 5) ? reference : transcript;
  }

  let listening, voiceTimer;
  function finishVoice(message = '', cancel = false) {
    const session = listening;
    listening = undefined;
    clearTimeout(voiceTimer);
    voiceStatus.textContent = message;
    microphone.setAttribute('aria-pressed', 'false');
    if (cancel && session) session.abort();
  }
  microphone.onclick = () => {
    if (listening) {
      finishVoice('', true);
      return;
    }
    if (!Recognition) {
      voiceStatus.textContent = 'A pesquisa por voz não está disponível aqui. Usa o microfone do teclado, se disponível.';
      input.focus();
      return;
    }
    try {
      const session = new Recognition();
      listening = session;
      session.lang = 'pt-PT';
      session.continuous = false;
      session.interimResults = false;
      session.onaudiostart = () => {
        if (listening === session) voiceStatus.textContent = 'A ouvir…';
      };
      session.onresult = event => {
        if (listening !== session) return;
        const transcript = event.results[event.resultIndex]?.[0]?.transcript.trim();
        if (!transcript) return;
        finishVoice();
        input.value = voiceQuery(transcript);
        submitSearch();
      };
      session.onend = () => {
        if (listening === session) finishVoice('Não ouvi a pesquisa. Toca no microfone e tenta novamente.');
      };
      session.onerror = ({ error }) => {
        if (listening !== session) return;
        const message = {
          'not-allowed': 'Permite o acesso ao microfone nas definições do navegador ou usa o ditado do teclado.',
          'service-not-allowed': 'Experimenta abrir o catálogo no Safari ou Chrome, ou usa o ditado do teclado.',
          'audio-capture': 'O microfone está indisponível. Verifica as definições do dispositivo.',
          'no-speech': 'Não ouvi a pesquisa. Toca no microfone e tenta novamente.',
          'network': 'A pesquisa por voz falhou. Verifica a ligação e tenta novamente.',
        }[error];
        finishVoice(message || 'Não foi possível iniciar a pesquisa por voz.');
      };
      input.blur();
      showFilters(false);
      microphone.setAttribute('aria-pressed', 'true');
      voiceStatus.textContent = 'A ativar o microfone…';
      session.start();
      voiceTimer = setTimeout(() => finishVoice('O microfone não recebeu a pesquisa. Tenta novamente.', true), 25000);
    } catch {
      finishVoice('Não foi possível ativar o microfone. Podes usar o ditado do teclado.');
    }
  };
  window.addEventListener('pagehide', () => finishVoice('', true));

  input.addEventListener('input', () => {
    screwLimit = screwsPageSize;
    finishVoice('', true);
    clear.hidden = !input.value;
    clearTimeout(timer);
    timer = setTimeout(restart, 120);
  });
  input.addEventListener('focus', () => {
    if (screwPanel.hidden) showFilters(false);
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    finishVoice('', true);
    submitSearch();
  });
  clear.onclick = () => {
    finishVoice('', true);
    input.value = '';
    screwLimit = screwsPageSize;
    restart();
    input.focus();
  };
  function showFilters(open) {
    filters.hidden = !open;
    hideFilters.hidden = !open;
    filtersButton.setAttribute('aria-expanded', String(open));
  }
  filtersButton.onclick = () => {
    if (screwPanel.hidden) {
      showFilters(filters.hidden);
      return;
    }
    screwFilters.open = !screwFilters.open;
    if (screwFilters.open) screwPanel.scrollIntoView({block: 'start'});
  };
  screwFilters.addEventListener('toggle', () => {
    if (!screwPanel.hidden) filtersButton.setAttribute('aria-expanded', String(screwFilters.open));
  });
  hideFilters.onclick = () => {
    showFilters(false);
    filtersButton.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };
  // These replace the older handlers, which ran the older search.
  for (const field of [family, subfamily, catalog]) field.onchange = openSelectedCatalogueSection;
  sort.onchange = () => {
    if(catalogueScope?.slug===screwCatalogue.slug)return restart();
    shown=pageSize;salesPage=1;render();
  };
  document.getElementById('clear-filters').onclick = () => {
    if (referenceFamily) setReferenceFamily();
    for (const field of selects) field.selectedIndex = 0;
    if (readingCatalogueFilter) openSelectedCatalogueSection();
    else restart();
  };
  function updateScope() {
    bar.classList.toggle('rq-campaign', Boolean(catalogueContext?.campaign));
    catalog.closest('label').hidden = Boolean(catalogueScope);
    const screws = catalogueScope?.slug === screwCatalogue.slug;
    screwPanel.hidden = !screws;
    filtersButton.setAttribute('aria-controls', screws ? screwFilters.id : filters.id);
    filtersButton.setAttribute('aria-expanded', String(screws ? screwFilters.open : !filters.hidden));
    if (!screws && !referenceFamily) {
      input.placeholder = searchPlaceholder;
      input.setAttribute('aria-label', searchLabel);
    }
    if (screws) {
      input.placeholder = 'Medida, norma ou referência';
      input.setAttribute('aria-label', 'Pesquisar no catálogo Parafusos');
    }
    scopeLabel.textContent = catalogueScope ? 'A pesquisar em ' + catalogueScope.name : '';
    if (catalogueScope) input.setAttribute('aria-describedby', scopeLabel.id);
    else input.removeAttribute('aria-describedby');
  }
  document.addEventListener('rq-catalogue', event => {
    if (!catalogueContext && !event.detail) return;
    const sameScrewReader = catalogueScope?.slug === screwCatalogue.slug
      && event.detail?.slug === screwCatalogue.slug && event.detail.preserveFilters;
    const wasScrewReader = !screwPanel.hidden;
    catalogueContext = catalogueScope = event.detail;
    if (sameScrewReader) {
      readingCatalogueFilter = true;
      renderScrews();
      return;
    }
    if (wasScrewReader || catalogueScope?.slug === screwCatalogue.slug) {
      screwSection = -1;
      screwFilterValues.clear();
      screwLimit = screwsPageSize;
      screwFilters.open = false;
    }
    readingCatalogueFilter = Boolean(event.detail?.preserveFilters);
    finishVoice('', true);
    input.value = '';
    previous = submittedQuestion = activeAnswer = undefined;
    if (!readingCatalogueFilter) {
      setReferenceFamily();
      for (const field of selects) field.selectedIndex = 0;
    }
    updateScope();
    if (catalogueScope?.ranking) loadSalesRanking();
    restart();
  });
  more.onclick = () => {
    shown += pageSize;
    render();
  };
  close.onclick = () => viewer.close();
  viewer.addEventListener('click', event => { if (event.target === viewer) viewer.close(); });

  let familyShortcuts, catalogueFamilyGroups;
  function familyGroups() {
    return catalogueFamilyGroups ??= QuickSearch.buildReferenceFamilies(PRODUCTS, window.QUICK_DATA.referenceFamilyNames);
  }

  function referenceFamilies() {
    return familyShortcuts ??= new Map(familyGroups().map(({ code, name }) => [code, code + ' · ' + name]));
  }

  let familyArtwork;
  function familyBanner(code) {
    if (!familyArtwork) {
      familyArtwork = new Map();
      for (const [ref] of PRODUCTS) {
        const familyCode = QuickSearch.referenceFamilyCode(ref);
        if (!familyCode) continue;
        const current = familyArtwork.get(familyCode);
        if (current && !current.page) continue;
        const photo = photos[ref];
        if (typeof photo === 'number') familyArtwork.set(familyCode, { sprite: photo });
        else if (photo) familyArtwork.set(familyCode, { src: photo });
        else if (!current) {
          const src = pageImage(ref);
          if (src) familyArtwork.set(familyCode, { src, page: true });
        }
      }
    }
    return familyArtwork.get(code);
  }

  window.BlinkerCabula.connect({
    thumbnail,
    copyButton,
    openProduct,
    explanationButton(product, beforeOpen) {
      const button = explanation.button(product[0]);
      button.onclick = () => {
        beforeOpen();
        openExplanation(product, button);
      };
      return button;
    },
    families: referenceFamilies,
    familyGroups,
    familyBanner,
    openFamily(code) {
      finishVoice('', true);
      for (const field of selects) field.selectedIndex = 0;
      catalogueScope = undefined;
      readingCatalogueFilter = false;
      updateScope();
      window.scrollTo(0, 0);
      lockFamily(code);
    },
  });
  // Photo analysis is global, even when the seller was browsing a scoped catalogue.
  const photoDomains = {
    pneumatic:/pneumat|racor|tecal|ar comprimido|suspensao/,
    electrical:/eletric|electric|eletron|electron|cablag|sensor|fusivel|rele/,
    hydraulic:/hidraul|hydraul|oleohidraul/,
    mechanical:/mecan|motor|transmissao|rolamento|suspensao/,
    fastening:/fixac|parafus|rebite|porca|anilha|abracadeira/,
    lighting:/ilumin|lampad|farol|led/,
    chemical:/quimic|limpez|lubrific|vedant|adesiv|tinta/,
    tools:/ferrament|chave|alicate|maquina|diagnost/
  };
  function photoDomainMatch(product,domain) {
    const pattern = photoDomains[domain];
    if (!pattern) return true;
    const ref = String(product[0]);
    const family = window.QUICK_DATA.referenceFamilyNames[QuickSearch.referenceFamilyCode(ref)] || [];
    return pattern.test(BlinkSearch.normalize([product[1],...family,...sections(ref)].join(' ')));
  }
  window.BlinkerPhotoCatalogue = {
    queries(analysis) { return QuickSearch.expandPhotoQueries(analysis); },
    lookup(queries) {
      if (!search) return null;
      return QuickSearch.photoMatches(search,queries,5,photoDomainMatch).map(group => ({...group,
        entries:group.entries.map(product => ({ref:String(product[0]),name:product[1],sources:referenceSources(String(product[0]))}))
      }));
    },
    illustrate(ref,container) {
      const photo = photos[ref], page = pageImage(ref);
      if (photo == null && !page) return false;
      appendProductThumbnail(container,photo,page);
      return true;
    },
    open(ref, photoNavigation) {
      const product = PRODUCTS.find(row => String(row[0]) === String(ref));
      if (!product) return false;
      openProduct(product,document.activeElement,photoNavigation);
      return true;
    },
    search(term) {
      // The photo search overrides the previous catalogue/family filter, not the toolbar layout.
      document.dispatchEvent(new CustomEvent('rq-catalogue',{detail:undefined}));
      setReferenceFamily();
      for (const field of selects) field.selectedIndex = 0;
      subfamily.selectedIndex = 0;
      readingCatalogueFilter = false;
      input.value = term;
      submitSearch();
    }
  };
  document.dispatchEvent(new Event('rq-ready'));

  // Let the page paint before building the index, which takes a moment on a phone.
  requestAnimationFrame(() => setTimeout(() => {
    search = QuickSearch.createSearch(BlinkSearch, PRODUCTS, window.QUICK_DATA);
    restart();
    followProductLink();
  }, 0));
})();

