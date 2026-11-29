/* The frame of the page defined in DESIGN.md: top strip, navigation, "Mais" menu and the catalogue home.
   Rearranges elements the older build steps create; their handlers and counters stay with them. */
(() => {
  'use strict';
  const header = document.querySelector('header');
  const main = document.querySelector('main');
  const bar = document.querySelector('.rq-bar');
  const area = document.querySelector('.rq-area');
  const prod = document.getElementById('prod');
  const cats = document.getElementById('cats');
  const grid = document.getElementById('catalogs');
  const library = document.getElementById('catalog-library');
  const input = document.getElementById('rq-q');
  if (!header || !main || !bar || !area || !prod || !cats || !grid || !library || !input) return;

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
  const subtitle = header.querySelector('.header-brand>div');
  const signature = header.querySelector('.signature');
  if (subtitle) strip.append(subtitle);
  if (signature) strip.append(signature);
  header.before(strip);

  const nav = make('nav', 'sx-nav');
  nav.setAttribute('aria-label', 'Principal');
  function item(name, label, action) {
    const button = control('sx-item sx-' + name);
    button.append(icon(name), make('span', '', label));
    button.onclick = action;
    nav.append(button);
    return button;
  }
  const catalogsItem = item('catalogs', 'Catálogos', home);
  item('search', 'Pesquisar', () => {
    window.scrollTo(0, 0);
    input.focus();
  });
  const moreItem = item('more', 'Mais', () => menu.showModal());
  moreItem.setAttribute('aria-haspopup', 'dialog');
  header.append(nav);
  // The search sits under the header and stays at the top while the page scrolls.
  header.after(bar);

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
  const replaced = ['Produtos', 'Catálogos visuais', '1HOURTEC'];
  const proposal = [...document.querySelectorAll('button')]
    .find(button => /^Proposta \(\d+\)$/.test(button.textContent));
  if (proposal) list.append(proposal);
  for (const entry of [...(oldNav?.children || [])]) {
    if (!replaced.includes(entry.textContent.trim())) list.append(entry);
  }
  if (oldNav) oldNav.hidden = true;
  menu.append(head, list);
  document.body.append(menu);
  menu.addEventListener('click', event => {
    if (event.target === menu || event.target.closest('.sx-menu-list>*')) menu.close();
  });

  // Catalogue home: the covers. Opening one replaces them with the reader.
  grid.before(make('h1', 'sx-title', 'Catálogos'));
  const back = control('sx-back');
  back.append(icon('back'), make('span', '', 'Todos os catálogos'));
  library.before(back);
  area.prepend(make('h1', 'sx-sr', 'Resultados da pesquisa'));
  // The reader shows the page first; the fields fold away and the other pages follow.
  const fields = [...library.querySelectorAll(':scope>.catalog-search-fields,:scope>.catalog-filters')];
  const page = document.getElementById('catalog-reader');
  const thumbs = document.getElementById('catalog-thumbs');
  if (fields.length && page && thumbs) {
    const folded = make('details', 'sx-fields');
    folded.append(make('summary', '', 'Secções e pesquisa no catálogo'), ...fields);
    library.querySelector(':scope>.price-heading')?.after(folded);
    thumbs.before(page);
  }
  let reading = location.hash === '#1hourtec';

  function sync() {
    cats.classList.toggle('sx-reading', reading);
    const onCatalogs = !cats.classList.contains('hide');
    const elsewhere = !onCatalogs && prod.classList.contains('hide');
    area.hidden = prod.classList.contains('hide');
    for (const [button, active] of [[catalogsItem, onCatalogs], [moreItem, elsewhere]]) {
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
  }
  // The filters panel belongs to the search: leaving for a catalogue closes it.
  function closeFilters() {
    const button = bar.querySelector('.rq-filters-button');
    if (button?.getAttribute('aria-expanded') === 'true') button.click();
  }
  const originalShow = show;
  show = function (id) {
    originalShow(id);
    sync();
  };
  const originalOpen = window.openCatalogPage;
  window.openCatalogPage = (slug, page) => {
    reading = true;
    closeFilters();
    const done = originalOpen(slug, page);
    sync();
    return done;
  };
  function home() {
    reading = false;
    closeFilters();
    closeModal();
    input.value = '';
    // Empties the filters and runs the empty search, which reports back below.
    document.getElementById('clear-filters').click();
    show('cats');
    window.scrollTo(0, 0);
  }
  goHome = () => {
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    home();
  };
  back.onclick = () => {
    reading = false;
    sync();
    window.scrollTo(0, 0);
  };
  // A query or a filter shows the results; emptying both returns to the covers.
  document.addEventListener('rq-change', event => {
    if (event.detail.active) show('prod');
    else if (!prod.classList.contains('hide')) show('cats');
  });
  if (!input.value && !prod.classList.contains('hide')) show('cats');
  sync();
})();
