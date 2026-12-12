(() => {
  const keys = {
    favorites: 'blinker-favoritos-v1',
    recent: 'blinker-recentes-v1',
    groups: 'blinker-grupos-favoritos-v1',
    families: 'blinker-familias-fixadas-v1',
  };
  const recentLimit = 20;
  const defaultGroup = 'Geral';
  const products = new Map(PRODUCTS.map(product => [String(product[0]), product]));
  const saved = {};
  let persistent = true;
  const titles = { recent: 'Recentes', families: 'Famílias', favorites: 'Favoritos' };
  let view = 'recent';
  let search;

  function read(name) {
    if (!persistent) return;
    try {
      const value = JSON.parse(localStorage.getItem(keys[name]) ?? '[]');
      saved[name] = Array.isArray(value) ? value : [];
    } catch (error) {
      if (!(error instanceof SyntaxError)) persistent = false;
    }
  }

  function write(name, value) {
    saved[name] = value;
    if (!persistent) return;
    try {
      localStorage.setItem(keys[name], JSON.stringify(value));
    } catch {
      persistent = false;
    }
  }

  for (const name of Object.keys(keys)) {
    saved[name] = [];
    read(name);
  }

  function make(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function button(text, action, className) {
    const node = make('button', text, className);
    node.type = 'button';
    node.onclick = action;
    return node;
  }

  const dialog = make('dialog', '', 'favorites-dialog');
  dialog.setAttribute('aria-labelledby', 'cabula-title');
  const header = make('div', '', 'cabula-header');
  const title = make('h2');
  title.id = 'cabula-title';
  const close = button('Fechar', () => dialog.close());
  close.autofocus = true;
  header.append(title, close);
  const message = make('p', '', 'cabula-message');
  message.setAttribute('role', 'status');
  const content = make('div');
  dialog.append(header, message, content);
  document.body.append(dialog);

  function updateButton(control) {
    const active = saved.favorites.includes(control.dataset.favoriteRef);
    control.setAttribute('aria-pressed', String(active));
    const star = active ? '★' : '☆';
    control.textContent = control.classList.contains('rq-favorite') ? star : star + ' Favoritos';
  }

  function favoriteButton(ref, compact = false) {
    ref = String(ref);
    const control = button('', () => toggle(ref), compact ? 'rq-favorite' : '');
    control.dataset.favoriteRef = ref;
    control.setAttribute('aria-label', 'Favoritos · ' + ref);
    control.title = 'Favoritos';
    updateButton(control);
    return control;
  }

  function toggle(ref) {
    read('favorites');
    read('groups');
    const favorites = saved.favorites;
    if (favorites.includes(ref)) {
      write('favorites', favorites.filter(value => value !== ref));
      write('groups', saved.groups.filter(entry => Array.isArray(entry) && entry[0] !== ref));
    } else {
      write('favorites', [...favorites, ref]);
    }
    refresh();
  }

  function groupEditor(ref, group) {
    const editor = make('details', '', 'cabula-group-editor');
    const summary = make('summary', 'Mudar de grupo');
    summary.dataset.groupRef = ref;
    const form = make('form', '', 'cabula-group');
    const label = make('label', 'Grupo');
    const field = make('input');
    field.value = group;
    field.maxLength = 40;
    field.setAttribute('aria-label', 'Grupo do favorito ' + ref);
    label.append(field);
    const save = make('button', 'Guardar grupo');
    save.type = 'submit';
    form.onsubmit = event => {
      event.preventDefault();
      read('groups');
      const name = field.value.trim().replace(/\s+/g, ' ') || defaultGroup;
      const groups = saved.groups.filter(entry => Array.isArray(entry) && entry[0] !== ref);
      write('groups', [...groups, [ref, name]]);
      refresh();
      content.querySelector('[data-group-ref="' + CSS.escape(ref) + '"]')?.focus();
    };
    form.append(label, save);
    editor.append(summary, form);
    return editor;
  }

  function productItem(ref, group) {
    const product = products.get(ref);
    const item = make('li', '', 'cabula-product');
    const name = button(product[1], () => {
      dialog.close();
      search.openProduct(product);
    }, 'cabula-name rq-name');
    const reference = make('span', ref, 'rq-ref');
    const meta = make('div', '', 'cabula-product-info');
    const actions = make('div', '', 'cabula-product-actions');
    const star = favoriteButton(ref, true);
    if (group !== undefined) star.addEventListener('click', () => close.focus());
    actions.append(reference, search.copyButton(ref, reference), star);
    meta.append(name, actions);
    item.append(search.thumbnail(product), meta);
    if (group !== undefined) item.append(groupEditor(ref, group));
    return item;
  }

  function showProducts() {
    const recent = view === 'recent';
    const refs = [...new Set(saved[view])].filter(ref => products.has(ref));
    if (!refs.length) return recent
      ? 'As fichas que abrires aparecem aqui.'
      : 'Toca na estrela junto de um produto para o guardar.';

    const groups = new Map();
    const groupsByRef = new Map(saved.groups.filter(entry => Array.isArray(entry)
      && typeof entry[0] === 'string' && typeof entry[1] === 'string'));
    for (const ref of refs) {
      const group = recent ? undefined : groupsByRef.get(ref) || defaultGroup;
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(ref);
    }
    for (const [group, refsInGroup] of groups) {
      if (group !== undefined) content.append(make('h3', group));
      const list = make('ul');
      list.append(...refsInGroup.map(ref => productItem(ref, group)));
      content.append(list);
    }
  }

  function focusFamilyPicker() {
    const pinned = content.querySelector('.cabula-pinned-families');
    pinned.open = true;
    pinned.querySelector('select').focus();
  }

  function familyTitleCodes(prefixes, requestedCode) {
    const limit = 5;
    let visible = prefixes.slice(0, limit).map(({code}) => code);
    if (requestedCode && !visible.includes(requestedCode) && prefixes.some(({code}) => code === requestedCode)) {
      visible = [...visible.slice(0, limit - 1), requestedCode].sort();
    }
    const remaining = prefixes.length - visible.length;
    return visible.join(' · ') + (remaining > 0 ? ' · +' + remaining : '');
  }

  function showFamilies() {
    const filter = make('input', '', 'cabula-family-search');
    filter.type = 'search';
    filter.placeholder = 'Filtrar por código ou produto';
    filter.setAttribute('aria-label', filter.placeholder);
    const list = make('ul', '', 'cabula-family-tree');
    const empty = make('p', 'Sem famílias ou subfamílias para essa pesquisa.');
    empty.setAttribute('role', 'status');
    empty.hidden = true;
    const items = [];
    for (const { id, label, prefixes } of search.familyGroups()) {
      const matches = [];
      const row = make('li');
      const group = make('details');
      const summary = make('summary');
      summary.append(make('span', id === 'without-main-family' ? label : id + ' · ' + label));
      const titleCodes = id !== 'without-main-family' && prefixes.length
        ? make('span', familyTitleCodes(prefixes), 'cabula-family-title-codes') : null;
      if (titleCodes) summary.append(titleCodes);
      group.append(summary);
      const all = button('Ver todos os produtos', () => {
        dialog.close();
        search.openFamily(undefined, id);
      });
      all.setAttribute('aria-label', 'Ver todos os produtos de ' + label);
      group.append(all);
      if (prefixes.length) {
        const children = make('ul', '', 'cabula-subfamilies');
        children.setAttribute('aria-label', 'Subfamílias de ' + label);
        for (const {code, description, names} of prefixes) {
          const child = make('li');
          const open = button('', () => {
            dialog.close();
            search.openFamily(code, id);
          });
          open.append(make('strong', code));
          if (description) open.append(make('span', description, 'cabula-subfamily-description'));
          open.setAttribute('aria-label', ['Subfamília ' + code, label, description].filter(Boolean).join(' · '));
          child.append(open);
          children.append(child);
          matches.push({node: child, code, names});
        }
        group.append(children);
      }
      row.append(group);
      list.append(row);
      items.push({row, group, id, label: BlinkSearch.normalize(label), matches, prefixes, titleCodes, wasOpen: false});
    }
    let filtering = false;
    filter.addEventListener('input', () => {
      const query = BlinkSearch.normalize(filter.value.trim());
      const terms = query.split(/\s+/).filter(Boolean);
      const codeOnly = /^\d{2,3}$/.test(query);
      let visible = 0;
      for (const item of items) {
        if (query && !filtering) item.wasOpen = item.group.open;
        const whole = !query || (terms.length === 1 && terms[0] === item.id)
          || (!codeOnly && terms.every(term => item.label.includes(term)));
        let found = false;
        for (const {node, code, names} of item.matches) {
          const matching = whole || query === code || (!codeOnly && names.some(name =>
            terms.every(term => code === term || item.label.includes(term) || name.includes(term))));
          node.hidden = !matching;
          found ||= matching;
        }
        item.row.hidden = !whole && !found;
        if (item.titleCodes) item.titleCodes.textContent = familyTitleCodes(item.prefixes, codeOnly ? query : '');
        if (!item.row.hidden) visible++;
        if (query) item.group.open = found;
        else if (filtering) item.group.open = item.wasOpen;
      }
      filtering = Boolean(query);
      empty.hidden = visible > 0;
    });
    content.append(filter, empty, list);
    showPinnedFamilies();
  }

  function showPinnedFamilies() {
    const picker = make('select');
    picker.setAttribute('aria-label', 'Escolher família');
    picker.append(new Option('Escolher família', ''));
    const families = search.families();
    const list = make('ul');
    for (const [id, label] of families) {
      if (!saved.families.includes(id)) {
        picker.append(new Option(label, id));
        continue;
      }
      const item = make('li', '', 'cabula-family');
      const open = button(label, () => {
        dialog.close();
        search.openFamily(id);
      }, 'cabula-name');
      const remove = button('Retirar', () => {
        read('families');
        write('families', saved.families.filter(value => value !== id));
        refresh();
        focusFamilyPicker();
      });
      remove.setAttribute('aria-label', 'Retirar família ' + label);
      item.append(open, remove);
      list.append(item);
    }
    const pin = button('Fixar', () => {
      read('families');
      write('families', [...new Set([...saved.families, picker.value])]);
      refresh();
      focusFamilyPicker();
    });
    pin.disabled = true;
    picker.onchange = () => { pin.disabled = !picker.value; };
    const controls = make('div', '', 'cabula-family-picker');
    controls.append(picker, pin);
    const pinned = make('details', '', 'cabula-pinned-families');
    pinned.append(make('summary', 'Códigos fixados'), controls, list);
    content.append(pinned);
  }

  function refresh() {
    document.querySelectorAll('[data-favorite-ref]').forEach(updateButton);
    if (!dialog.open) return;
    content.replaceChildren();
    const hint = view === 'families' ? showFamilies() : showProducts();
    message.textContent = [persistent ? '' : 'As alterações ficam guardadas durante esta sessão.', hint]
      .filter(Boolean).join(' ');
    message.hidden = !message.textContent;
  }

  function remember(ref) {
    if (!products.has(ref)) return;
    read('recent');
    write('recent', [ref, ...saved.recent.filter(value => value !== ref)].slice(0, recentLimit));
  }

  function addControl(ref) {
    if (!products.has(ref)) return;
    const heading = document.querySelector('#modal .dialog h3');
    if (!heading || heading.parentElement.querySelector('[data-favorite-ref]')) return;
    heading.after(favoriteButton(ref));
  }

  const previousDetail = detail;
  detail = function (ref) {
    previousDetail(ref);
    remember(String(ref));
    addControl(String(ref));
  };
  const initial = location.hash.match(/^#ficha\/([A-Za-z0-9_-]+)$/);
  if (initial) {
    remember(initial[1]);
    addControl(initial[1]);
  }

  window.BlinkerCabula = {
    connect(controls) {
      search = controls;
      // The search data can add promotion-only references after this script starts.
      for (const product of PRODUCTS) products.set(String(product[0]), product);
    },
    favoriteButton,
    open(section = 'recent') {
      if (!search || !Object.hasOwn(titles, section)) return;
      view = section;
      title.textContent = titles[view];
      for (const name of Object.keys(keys)) read(name);
      dialog.showModal();
      refresh();
    },
  };
  window.addEventListener('storage', event => {
    const names = Object.keys(keys).filter(name => keys[name] === event.key || event.key === null);
    if (!names.length) return;
    for (const name of names) read(name);
    refresh();
  });
})();
