/* The frame of the page defined in DESIGN.md: top strip, navigation, "Mais" menu and the catalogue home.
   Rearranges elements the older build steps create; their handlers and counters stay with them. */
(() => {
  'use strict';
  const header = document.querySelector('header');
  const main = document.querySelector('main');
  const bar = document.querySelector('.rq-bar');
  const prod = document.getElementById('prod');
  const cats = document.getElementById('cats');
  const grid = document.getElementById('catalogs');
  const library = document.getElementById('catalog-library');
  const input = document.getElementById('rq-q');
  const startup = document.getElementById('sx-startup-status');
  const form = bar.querySelector('form');
  let ready = false, pending, area, alphabetical, promotionBack, resultsTitle;
  function whenReady(action) {
    if (ready) return action();
    pending = action;
    startup.hidden = false;
  }
  function queueSearch(event) {
    event.preventDefault();
    whenReady(() => form.requestSubmit());
  }
  form.addEventListener('submit', queueSearch);
  for (const button of bar.querySelectorAll('.rq-filters-button, .rq-microphone')) {
    button.onclick = () => whenReady(() => button.click());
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
  const paths = {
    catalogs: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20 20',
    families: 'M3 6h7l2 2h9v12H3z',
    recent: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 7v5l3 2',
    alphabetical: 'M3 17l4-10 4 10M4.6 13h4.8M14 7h7l-7 10h7',
    more: 'M4 7h16M4 12h16M4 17h16',
    back: 'M15 5l-7 7 7 7',
  };
  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('sx-icon');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', paths[name]);
    svg.append(path);
    return svg;
  }

  // Top strip with the signature, then the header with the wordmark and the navigation.
  const strip = make('div', 'sx-strip');
  const signature = header.querySelector('.signature');
  header.querySelector('.header-brand>div')?.remove();
  if (signature) strip.append(signature);
  header.before(strip);

  // The legacy scripts populate main's nav before those entries move into "Mais".
  const nav = make('div', 'sx-nav');
  nav.setAttribute('role', 'navigation');
  nav.setAttribute('aria-label', 'Principal');
  function item(name, label, action) {
    const button = control('sx-item sx-' + name);
    button.append(icon(name), make('span', '', label));
    button.onclick = action;
    nav.append(button);
    return button;
  }
  const catalogsItem = item('catalogs', 'Catálogos', () => whenReady(home));
  catalogsItem.setAttribute('aria-current', 'page');
  header.querySelector('.brand-home').onclick = () => whenReady(() => goHome());
  const familiesItem = item('families', 'Família', () => whenReady(() => {
    const screws = document.getElementById('rq-screw-panel');
    if (screws && !screws.hidden && !cats.classList.contains('hide')) {
      screws.querySelector('button').focus({ preventScroll: true });
      screws.scrollIntoView({block: 'start'});
      return;
    }
    if (!catalogueFiltersAreLocal()) {
      window.BlinkerCabula.open('families');
      return;
    }
    const filtersButton = bar.querySelector('.rq-filters-button');
    if (filtersButton.getAttribute('aria-expanded') !== 'true') filtersButton.click();
    const picker = document.getElementById('family');
    if (!picker.closest('label').hidden) picker.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }));
  familiesItem.setAttribute('aria-haspopup', 'dialog');
  item('recent', 'Recentes', () => whenReady(() => window.BlinkerCabula.open('recent')))
    .setAttribute('aria-haspopup', 'dialog');
  item('search', 'Pesquisar', () => {
    window.scrollTo(0, 0);
    input.focus();
  });
  const alphabeticalItem = item('alphabetical', 'A–Z', () => whenReady(openAlphabetical));
  alphabeticalItem.setAttribute('aria-label', 'Índice A–Z');
  alphabeticalItem.setAttribute('aria-controls', 'alphabetical-index');
  const moreItem = item('more', 'Mais', () => whenReady(() => menu.showModal()));
  moreItem.setAttribute('aria-haspopup', 'dialog');
  header.append(nav);

  // Everything that is not a catalogue or the search goes into "Mais".
  const menu = make('dialog', 'sx-menu');
  menu.setAttribute('aria-labelledby', 'sx-menu-title');
  const title = make('h2', '', 'Mais');
  title.id = 'sx-menu-title';
  const close = control('sx-close', 'Fechar');
  close.onclick = () => menu.close();
  const head = make('div', 'sx-menu-head');
  head.append(title, close);
  const list = make('div', 'sx-menu-list');
  const oldNav = main.querySelector(':scope>nav');
  oldNav.hidden = true;
  function populateMenu() {
    for (const [view, label] of [['families', 'Famílias'], ['favorites', 'Favoritos']]) {
      const entry = control('', label);
      entry.setAttribute('aria-haspopup', 'dialog');
      entry.onclick = () => {
        menu.close();
        window.BlinkerCabula.open(view);
      };
      list.append(entry);
    }
    const gio = make('a', 'action', 'Criador de campanhas GIO');
    gio.href = '/gio.html';
    list.append(gio);
    const audit = make('a', 'action', 'Auditoria dos catálogos');
    audit.href = '/auditoria.html';
    list.append(audit);
    const replaced = ['Produtos', 'Catálogos visuais', '1HOURTEC'];
    const proposal = [...document.querySelectorAll('button')]
      .find(button => /^Proposta \(\d+\)$/.test(button.textContent));
    if (proposal) list.append(proposal);
    for (const entry of [...oldNav.children]) {
      if (!replaced.includes(entry.textContent.trim())) list.append(entry);
    }
  }
  menu.append(head, list);
  document.body.append(menu);
  menu.addEventListener('click', event => {
    if (event.target === menu || event.target.closest('.sx-menu-list>*')) menu.close();
  });

  // Each catalogue shows its banner. The banner carries the title, so the name is only read out;
  // it comes back on screen if the image fails to load.
  const banners = {
    'Auto Geral': 'auto-geral',
    'Auto Pequeno Material': 'auto-pequeno-material',
    'Veículos Industriais': 'veiculos-industriais',
    'Calçado Sparco': 'calcado-sparco',
    'Car Wash': 'car-wash',
    'Especial Hotéis': 'especial-hoteis',
    'Hotelaria': 'hotelaria',
    'Indústria Alimentar · PDF disponível': 'industria-alimentar',
    'Limpa Pára-brisas': 'limpa-para-brisas',
    'Manutenção Geral': 'manutencao-geral',
    'Manutenção Pequeno Material': 'manutencao-pequeno-material',
    'Parafusos': 'parafusos',
    'Rebites': 'rebites',
    'Roupa 2026–2027': 'roupa-2026-2027',
    'Ofertas de Roupa': 'ofertas-roupa',
    'Novos Gadgets': 'novos-gadgets',
    '1HOURTEC': '1hourtec',
  };
  const catalogueNames = new Map(Object.entries(banners).map(([name, slug]) => [slug, name]));
  const legacyCatalogueNames = {
    'limpa-para-brisas': 'Limpa-para-brisas',
  };
  function setCatalogueScope(slug, preserveFilters = false) {
    const name = catalogueNames.get(slug);
    const index = FAMILY_DATA.catalogs.indexOf(legacyCatalogueNames[slug] || name);
    document.dispatchEvent(new CustomEvent('rq-catalogue', {
      detail: name ? { slug, name, id: index < 0 ? undefined : String(index), preserveFilters } : undefined,
    }));
  }

  for (const card of grid.children) {
    const name = card.querySelector('b');
    const image = card.querySelector('img');
    const file = name && banners[name.textContent.trim()];
    if (!file || !image) continue;
    const original = image.dataset.cover;
    image.onerror = () => {
      image.onerror = null;
      image.src = original;
      name.classList.remove('sx-sr');
    };
    card.querySelector('button').onclick = () => whenReady(() => window.openCatalogPage(file, 1));
  }

  // Catalogue home: the banners. Opening one replaces them with the reader.
  const promotionBanners = new Map();
  let activePromotion;
  for (const [campaign, name] of [
    ['sortidos', 'Sortidos em promoção'],
    ['volume', 'Promoções de Volume'],
    ['tools', 'Promoções de ferramentas'],
    ['monthly', 'Promoções de dezembro'],
  ]) {
    const promotion = document.getElementById('sx-' + campaign + '-promotion');
    if (!promotion) continue;
    const button = promotion.content.querySelector('button');
    promotionBanners.set(campaign, { button, name });
    button.onclick = () => whenReady(() => {
      history.pushState({ ...history.state, blinkerPromotion: campaign }, '');
      openPromotion(campaign);
    });
    grid.prepend(promotion.content);
  }
  const rankingName = 'Top Vendas Blinker';
  const rankingButton = control('catalog-card-button sx-ranking-banner');
  const rankingImage = make('img');
  rankingImage.src = 'assets/banners-catalogos/top-vendas.webp';
  rankingImage.alt = '';
  rankingImage.loading = 'lazy';
  rankingImage.onerror = () => { rankingImage.hidden = true; };
  const rankingLabel = make('span', 'sx-ranking-label', 'Top Vendas');
  rankingLabel.append(make('strong', '', 'Blinker'));
  rankingButton.append(rankingImage, rankingLabel);
  rankingButton.onclick = () => whenReady(() => {
    history.pushState({ ...history.state, blinkerPromotion: 'top-vendas' }, '');
    openPromotion('top-vendas');
  });
  const rankingCard = make('div', 'panel');
  rankingCard.append(rankingButton);
  grid.append(rankingCard);
  promotionBanners.set('top-vendas', { button: rankingButton, name: rankingName, ranking: true });

  grid.before(make('h1', 'sx-title', 'Catálogos'));
  const back = control('sx-back');
  back.append(icon('back'), make('span', '', 'Todos os catálogos'));
  // Show the catalogue page first, with navigation available even when no page matches.
  const fields = [...library.querySelectorAll(':scope>.catalog-search-fields,:scope>.catalog-filters')];
  const page = document.getElementById('catalog-reader');
  const thumbs = document.getElementById('catalog-thumbs');
  if (fields.length && page && thumbs) {
    const folded = make('details', 'sx-fields');
    folded.append(make('summary', '', 'Secções e pesquisa no catálogo'), ...fields);
    const original = document.getElementById('catalog-original');
    if (original) folded.append(original);
    const controls = make('div', 'sx-catalogue-controls');
    controls.append(back, folded);
    thumbs.before(page, controls);
  }
  document.getElementById('catalog-results')?.classList.add('sx-sr');
  document.getElementById('thumb-position')?.classList.add('sx-sr');
  if (page) enablePageGestures(page);

  function enablePageGestures(reader) {
    const previous = reader.querySelector('#catalog-prev');
    const next = reader.querySelector('#catalog-next');
    const imageLink = reader.querySelector('#catalog-zoom');
    if (!previous || !next || !imageLink) return;

    enablePageTurns(reader, imageLink);

    // Use the reader's existing controls to keep the page, thumbnails and prices in sync.
    previous.hidden = next.hidden = true;
    reader.querySelector('#catalog-position')?.parentElement.classList.add('sx-sr');
    const hint = make('p', 'sx-sr', 'Desliza na imagem para mudar de página. No teclado, usa as setas.');
    hint.id = 'catalog-gesture-hint';
    imageLink.setAttribute('aria-describedby', hint.id);
    imageLink.before(hint);
    enableLandscapeReader(reader, imageLink);

    addPageSwipe(imageLink, direction => (direction > 0 ? next : previous).click());
    imageLink.addEventListener('click', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (!window.openBlinkerImage || !imageLink.getAttribute('href')) return;
      event.preventDefault();
      window.openBlinkerImage(imageLink.href, imageLink.querySelector('img')?.alt || 'Página do catálogo');
    });
    imageLink.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      (event.key === 'ArrowLeft' ? previous : next).click();
    });
  }

  function addPageSwipe(surface, turnPage) {
    let start;
    surface.addEventListener('touchstart', event => {
      start = event.touches.length === 1 && (window.visualViewport?.scale ?? 1) <= 1.05
        ? event.touches[0] : null;
    }, { passive: true });
    surface.addEventListener('touchmove', event => {
      if (event.touches.length !== 1) start = null;
    }, { passive: true });
    surface.addEventListener('touchcancel', () => { start = null; });
    surface.addEventListener('touchend', event => {
      const origin = start;
      start = null;
      if (!origin || event.touches.length || (window.visualViewport?.scale ?? 1) > 1.05) return;
      const end = [...event.changedTouches].find(touch => touch.identifier === origin.identifier);
      if (!end) return;
      const horizontal = end.clientX - origin.clientX;
      const vertical = end.clientY - origin.clientY;
      if (Math.abs(horizontal) < 45 || Math.abs(horizontal) <= Math.abs(vertical) * 1.4) return;
      event.preventDefault();
      turnPage(horizontal < 0 ? 1 : -1);
    }, { passive: false });
  }

  function enableLandscapeReader(reader, imageLink) {
    const landscape = window.matchMedia('(orientation: landscape) and (max-height: 600px)');
    const touch = window.matchMedia('(any-pointer: coarse)');
    const dialog = make('dialog', 'sx-landscape-reader');
    dialog.setAttribute('aria-label', 'Catálogo em ecrã total');
    const exit = control('sx-landscape-exit', '×');
    exit.setAttribute('aria-label', 'Sair do ecrã total');
    dialog.append(exit);
    document.body.append(dialog);

    const leaflet = make('div', 'sx-landscape-leaflet');
    leaflet.hidden = true;
    const picture = make('img');
    const message = make('p');
    message.setAttribute('role', 'status');
    const controls = make('div', 'sx-leaflet-controls');
    const previous = control('', '‹');
    previous.setAttribute('aria-label', 'Página anterior');
    const next = control('', '›');
    next.setAttribute('aria-label', 'Página seguinte');
    const pdf = make('a', 'action', 'PDF');
    pdf.target = '_blank';
    pdf.rel = 'noopener noreferrer';
    controls.append(previous, pdf, next);
    leaflet.append(picture, message, controls);
    dialog.prepend(leaflet);

    const slot = make('div', '');
    slot.hidden = true;
    imageLink.before(slot);
    const select = document.getElementById('catalog-select');
    const productModal = document.getElementById('modal');
    let active, dismissed, leafletPage = 1, request, imageUrl;

    function clearLeaflet() {
      request?.abort();
      picture.removeAttribute('src');
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      imageUrl = undefined;
    }

    async function showLeaflet(number) {
      const { source, name } = active;
      if (number < 1 || number > source.pages) return;
      leafletPage = number;
      clearLeaflet();
      request = new AbortController();
      const { signal } = request;
      picture.hidden = true;
      picture.alt = name + ' · página ' + number + ' de ' + source.pages;
      message.textContent = 'A carregar a página ' + number + '…';
      previous.disabled = number === 1;
      next.disabled = number === source.pages;
      pdf.href = source.url + '&page=' + number;
      try {
        const blob = await window.BlinkerRenderLeaflet(source, number, signal);
        if (signal.aborted) return;
        imageUrl = URL.createObjectURL(blob);
        picture.src = imageUrl;
        await picture.decode();
        if (signal.aborted) return;
        picture.hidden = false;
        message.textContent = '';
      } catch {
        if (!signal.aborted) message.textContent = 'Não foi possível carregar a página. Podes abrir o PDF.';
      }
    }
    previous.onclick = () => showLeaflet(leafletPage - 1);
    next.onclick = () => showLeaflet(leafletPage + 1);
    dialog.addEventListener('keydown', event => {
      if (!active?.source || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      showLeaflet(leafletPage + (event.key === 'ArrowLeft' ? -1 : 1));
    });
    addPageSwipe(leaflet, direction => showLeaflet(leafletPage + direction));

    function leave() {
      if (!active) return;
      if (active.source) {
        clearLeaflet();
        leaflet.hidden = true;
      } else if (active.ranking) {
        const pageButton = active.ranking.querySelector('.rq-sales-pdf-page');
        if (pageButton) pageButton.tabIndex = 0;
        active.placeholder.replaceWith(active.ranking);
      } else {
        slot.after(imageLink);
        slot.hidden = true;
      }
      active = undefined;
      dialog.classList.remove('sx-ranking-reader');
      if (dialog.open) dialog.close();
    }

    function syncLandscape() {
      const readingCatalogue = cats.classList.contains('sx-reading') &&
        !cats.classList.contains('hide') && !reader.hidden && imageLink.getAttribute('href');
      const onResults = !prod.classList.contains('hide');
      const source = onResults && window.QUICK_DATA?.promotionLeaflets?.[activePromotion];
      const ranking = onResults && promotionBanners.get(activePromotion)?.ranking
        && document.querySelector('.rq-sales-reader:not([hidden])');
      const id = source || ranking ? activePromotion : readingCatalogue ? select.value : undefined;
      const autoLandscape = landscape.matches && (touch.matches || navigator.maxTouchPoints > 0);
      const manualRanking = ranking && history.state?.blinkerPdfReader;
      if (!id || (!autoLandscape && !manualRanking)) {
        if (!landscape.matches || (!id && !cats.classList.contains('sx-reading'))) dismissed = undefined;
        leave();
        return;
      }
      if (active?.id === id) return;
      leave();
      if (dismissed === id) return;
      dismissed = undefined;
      if (document.querySelector('dialog[open]') || productModal?.querySelector('.dialog')?.getClientRects().length) return;
      const name = source ? promotionBanners.get(id).name : undefined;
      const number = dialog.dataset.leaflet === id ? leafletPage : 1;
      active = { id, source, name, ranking };
      if (ranking) {
        dialog.classList.add('sx-ranking-reader');
        exit.textContent = 'Fechar PDF';
        exit.setAttribute('aria-label', 'Fechar PDF');
        active.placeholder = document.createComment('Catálogo Top Vendas');
        ranking.before(active.placeholder);
        dialog.prepend(ranking);
        const pageButton = ranking.querySelector('.rq-sales-pdf-page');
        if (pageButton) pageButton.tabIndex = -1;
        dialog.setAttribute('aria-label', 'Top Vendas Blinker em ecrã total');
      } else {
        exit.textContent = '×';
        exit.setAttribute('aria-label', 'Sair do ecrã total');
        dialog.setAttribute('aria-label', 'Catálogo em ecrã total');
      }
      if (source) {
        dialog.dataset.leaflet = id;
        leaflet.hidden = false;
        showLeaflet(number);
      } else if (!ranking) {
        slot.style.height = imageLink.offsetHeight + 'px';
        slot.hidden = false;
        dialog.prepend(imageLink);
      }
      dialog.showModal();
      (source || ranking ? exit : imageLink).focus({ preventScroll: true });
    }

    function dismiss(event) {
      event.preventDefault();
      if (!active) return;
      const focus = active.ranking ? active.ranking.querySelector('.rq-sales-fullscreen')
        : active.source ? promotionBack : imageLink;
      const fromPdfButton = active.ranking && history.state?.blinkerPdfReader;
      dismissed = active.id;
      leave();
      focus.focus({ preventScroll: true });
      if (fromPdfButton) history.back();
    }

    exit.addEventListener('click', dismiss);
    dialog.addEventListener('cancel', dismiss);
    document.addEventListener('close', syncLandscape, true);
    landscape.addEventListener('change', () => {
      if (landscape.matches && !active) dismissed = undefined;
      syncLandscape();
    });
    touch.addEventListener('change', syncLandscape);
    document.addEventListener('rq-change', syncLandscape);
    document.addEventListener('rq-sales-page', syncLandscape);
    document.addEventListener('rq-sales-fullscreen', () => {
      if (active?.ranking || !promotionBanners.get(activePromotion)?.ranking) return;
      if (!history.state?.blinkerPdfReader) {
        history.pushState({ ...history.state, blinkerPdfReader: true }, '');
      }
      dismissed = undefined;
      syncLandscape();
    });
    window.addEventListener('popstate', () => {
      if (active?.ranking && !history.state?.blinkerPdfReader) {
        dismissed = landscape.matches ? active.id : undefined;
        leave();
      } else if (history.state?.blinkerPdfReader) {
        dismissed = undefined;
        syncLandscape();
      }
    });
    const observer = new MutationObserver(syncLandscape);
    observer.observe(cats, { attributes: true, attributeFilter: ['class'] });
    observer.observe(prod, { attributes: true, attributeFilter: ['class'] });
    observer.observe(reader, { attributes: true, attributeFilter: ['hidden'] });
    observer.observe(imageLink, { attributes: true, attributeFilter: ['href'] });
    if (productModal) observer.observe(productModal, {
      childList: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'],
    });
    syncLandscape();
  }

  function enablePageTurns(reader, imageLink) {
    const image = reader.querySelector('#catalog-image');
    if (!image) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let requested, displayed, turn;

    document.addEventListener('blinker-catalogue-prices', ({ detail }) => {
      const { slug, number } = detail;
      if (requested?.slug === slug && requested.number === number && requested.url === image.src) return;
      turn?.remove();
      requested = { slug, number, url: image.src };
      pageLoaded();
    });
    image.addEventListener('load', pageLoaded);
    image.addEventListener('error', () => { displayed = undefined; });

    function pageLoaded() {
      if (!requested || !image.complete || !image.naturalWidth || image.currentSrc !== requested.url) return;
      const previous = displayed;
      displayed = requested;
      if (!previous || previous.slug !== displayed.slug || previous.number === displayed.number ||
          previous.url === displayed.url || reducedMotion.matches || !image.getClientRects().length ||
          (window.visualViewport?.scale ?? 1) > 1.05) return;

      const layer = make('span', 'sx-page-turn');
      layer.dataset.direction = displayed.number > previous.number ? 'forward' : 'backward';
      layer.setAttribute('aria-hidden', 'true');
      const leaf = make('span', 'sx-page-turn-leaf');
      const paper = make('img');
      paper.alt = '';
      paper.src = previous.url;
      leaf.append(paper);
      layer.append(leaf);
      turn = layer;
      leaf.addEventListener('animationend', () => layer.remove(), { once: true });
      leaf.addEventListener('animationcancel', () => layer.remove(), { once: true });
      imageLink.append(layer);
    }
  }

  let reading = location.hash === '#1hourtec';

  function catalogueFiltersAreLocal() {
    return Boolean(activePromotion || document.getElementById('catalog').value
      || (reading && (!cats.classList.contains('hide') || !prod.classList.contains('hide'))));
  }

  function sync() {
    cats.classList.toggle('sx-reading', reading);
    const onCatalogs = !cats.classList.contains('hide');
    if (onCatalogs && reading) library.style.scrollMarginTop = `${bar.offsetHeight + 8}px`;
    if (catalogueFiltersAreLocal()) familiesItem.removeAttribute('aria-haspopup');
    else familiesItem.setAttribute('aria-haspopup', 'dialog');
    const onAlphabetical = !alphabetical.hidden;
    const elsewhere = !onCatalogs && !onAlphabetical && prod.classList.contains('hide');
    area.hidden = prod.classList.contains('hide');
    if (!activePromotion) {
      resultsTitle.textContent = 'Resultados da pesquisa';
      resultsTitle.classList.add('sx-sr');
    }
    for (const [button, active] of [[catalogsItem, onCatalogs], [alphabeticalItem, onAlphabetical], [moreItem, elsewhere]]) {
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
  }
  // The filters panel belongs to the search: leaving for a catalogue closes it.
  function closeFilters() {
    const button = bar.querySelector('.rq-filters-button');
    if (button?.getAttribute('aria-expanded') === 'true') button.click();
  }
  function clearPromotion() {
    if (!activePromotion) return;
    activePromotion = undefined;
    promotionBack.hidden = true;
    const state = { ...history.state };
    delete state.blinkerPromotion;
    history.replaceState(state, '');
  }
  function openAlphabetical() {
    if (alphabetical.hidden) {
      reading = false;
      clearPromotion();
      closeFilters();
      closeModal();
      setCatalogueScope();
      input.value = '';
      document.getElementById('clear-filters').click();
      alphabetical.dispatchEvent(new Event('rq-index-open'));
      show('alphabetical-index');
    }
    window.scrollTo(0, 0);
    alphabetical.querySelector('h1').focus({ preventScroll: true });
  }
  function openPromotion(campaign) {
    const banner = promotionBanners.get(campaign);
    if (!banner || activePromotion === campaign) return;
    activePromotion = campaign;
    reading = false;
    closeFilters();
    promotionBack.hidden = false;
    resultsTitle.textContent = banner.ranking ? banner.name : 'Resultados da pesquisa';
    resultsTitle.classList.toggle('sx-sr', !banner.ranking);
    document.dispatchEvent(new CustomEvent('rq-catalogue', {
      detail: banner.ranking ? { ranking: true, name: banner.name } : { campaign, name: banner.name },
    }));
    window.scrollTo(0, 0);
    promotionBack.focus({ preventScroll: true });
  }
  function home() {
    if (activePromotion && history.state?.blinkerPromotion) {
      history.back();
      return;
    }
    reading = false;
    closeFilters();
    closeModal();
    setCatalogueScope();
    input.value = '';
    // Empties the filters and runs the empty search, which reports back below.
    document.getElementById('clear-filters').click();
    show('cats');
    window.scrollTo(0, 0);
  }
  document.addEventListener('rq-ready', () => {
    area = document.querySelector('.rq-area');
    const salesSheet = area.querySelector('.rq-sales-sheet');
    if (salesSheet) addPageSwipe(salesSheet, direction => {
      salesSheet.dispatchEvent(new CustomEvent('rq-sales-swipe', { detail: direction }));
    });
    alphabetical = document.getElementById('alphabetical-index');
    promotionBack = control('sx-back');
    promotionBack.append(icon('back'), make('span', '', 'Voltar aos catálogos'));
    promotionBack.hidden = true;
    promotionBack.onclick = home;
    resultsTitle = make('h1', 'sx-title sx-sr', 'Resultados da pesquisa');
    area.prepend(promotionBack, resultsTitle);
    populateMenu();
    form.removeEventListener('submit', queueSearch);
    const originalShow = show;
    show = function (id) {
      originalShow(id);
      alphabetical.hidden = id !== alphabetical.id;
      sync();
    };
    const originalOpen = window.openCatalogPage;
    window.openCatalogPage = (slug, page, reference, selection) => {
      const activeReference = reference || location.hash.match(/^#ficha\/([A-Za-z0-9_-]+)$/)?.[1];
      clearPromotion();
      reading = true;
      if (!selection) closeFilters();
      setCatalogueScope(slug, Boolean(selection));
      const done = originalOpen(slug, page, selection?.tocIndex);
      sync();
      return Promise.resolve(done).then(() => {
        window.BlinkerCataloguePrices?.selectReference(activeReference, slug, page);
      });
    };
    const catalogueSelect = document.getElementById('catalog-select');
    catalogueSelect.addEventListener('change', () => setCatalogueScope(catalogueSelect.value));
    goHome = () => {
      if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
      home();
    };
    back.onclick = goHome;
    // A query or a filter shows the results; emptying both returns to the covers.
    document.addEventListener('rq-change', event => {
      if (event.detail.active) show('prod');
      else if (!prod.classList.contains('hide')) show('cats');
    });
    window.addEventListener('popstate', event => {
      const campaign = event.state?.blinkerPromotion;
      if (campaign) openPromotion(campaign);
      else if (activePromotion) {
        const banner = promotionBanners.get(activePromotion);
        activePromotion = undefined;
        promotionBack.hidden = true;
        home();
        banner.button.focus({ preventScroll: true });
      }
    });
    if (history.state?.blinkerPromotion) openPromotion(history.state.blinkerPromotion);
    if (reading) setCatalogueScope('1hourtec');
    if (!input.value && !prod.classList.contains('hide')) show('cats');
    sync();
    ready = true;
    startup.hidden = true;
    pending?.();
    pending = undefined;
  }, { once: true });
  document.addEventListener('DOMContentLoaded', () => {
    if (ready) return;
    startup.replaceChildren('Não foi possível carregar os dados do catálogo. ');
    const retry = make('a', '', 'Tentar novamente');
    retry.href = '';
    startup.append(retry);
    startup.hidden = false;
  }, { once: true });
  document.documentElement.removeAttribute('data-sx-starting');
})();
