(() => {
  const button = document.querySelector('.rq-photo');
  const input = document.getElementById('rq-q');
  if (!button || !input) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'blinker-photo-dialog blinker-photo-search';
  dialog.setAttribute('aria-labelledby','blinker-photo-title');
  dialog.innerHTML = `
    <header class="photo-header">
      <button type="button" class="photo-home" data-home aria-label="Regressar à página principal">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>
        Página principal
      </button>
      <h2 id="blinker-photo-title">Pesquisa por fotografia</h2>
    </header>
    <div class="photo-content">
      <section class="photo-input-card">
        <div class="photo-image-area">
          <img alt="Fotografia selecionada" data-preview hidden>
          <div class="photo-empty" data-empty>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 6h4l2-2h4l2 2h4v14H4z"/><circle cx="12" cy="12.5" r="3.5"/></svg>
            <strong>Fotografia da peça</strong>
            <span>Fotografa ou seleciona uma imagem.</span>
          </div>
          <button type="button" class="photo-pick" data-pick>Escolher fotografia</button>
          <input type="file" accept="image/*" hidden aria-label="Selecionar fotografia">
        </div>
        <details class="photo-context" open>
          <summary>Contexto adicional <small>Opcional</small></summary>
          <label for="photo-context-input" class="photo-context-label">Marca, aplicação ou veículo</label>
          <input id="photo-context-input" type="text" data-context maxlength="400" placeholder="Ex.: camião, circuito de ar">
        </details>
        <p class="photo-privacy">Evita dados de clientes na fotografia. A imagem só é enviada à IA ao analisar.</p>
      </section>
      <p class="photo-status" role="status" hidden></p>
      <section data-analysis hidden>
        <section class="photo-identification">
          <span class="photo-kicker">Identificação provável</span>
          <h3 data-identification></h3>
          <details class="photo-details">
            <summary>Ver análise técnica</summary>
            <p data-geometry></p><p data-evidence></p><p data-uncertainty></p><p data-question></p>
          </details>
        </section>
        <section class="photo-results">
          <div class="photo-results-heading"><h3>Produtos Blinker</h3><span data-result-count></span></div>
          <p class="photo-disclaimer">Confirma a peça, as medidas e a compatibilidade.</p>
          <div data-candidates></div>
        </section>
        <details class="photo-alternatives">
          <summary>Outros termos de pesquisa</summary>
          <div data-terms></div>
        </details>
      </section>
      <section class="photo-manual" data-manual hidden>
        <label for="photo-query-input">Pesquisar manualmente</label>
        <div class="photo-manual-row"><input id="photo-query-input" type="text" data-query maxlength="100"><button type="button" data-search>Pesquisar</button></div>
      </section>
    </div>
    <footer class="photo-footer">
      <button type="button" class="photo-secondary" data-new hidden>Nova fotografia</button>
      <button type="button" class="photo-primary" data-analyze disabled>Analisar fotografia</button>
    </footer>`;
  document.body.append(dialog);
  const file = dialog.querySelector('input[type=file]'), preview = dialog.querySelector('img');
  const status = dialog.querySelector('[role=status]'), query = dialog.querySelector('[data-query]');
  const context = dialog.querySelector('[data-context]'), analysis = dialog.querySelector('[data-analysis]');
  const candidates = dialog.querySelector('[data-candidates]'), terms = dialog.querySelector('[data-terms]');
  const content = dialog.querySelector('.photo-content'), pick = dialog.querySelector('[data-pick]');
  const manual = dialog.querySelector('[data-manual]'), empty = dialog.querySelector('[data-empty]'), fresh = dialog.querySelector('[data-new]');
  const analyze = dialog.querySelector('[data-analyze]'), search = dialog.querySelector('[data-search]');
  let image, generation = 0, controller, suspended = false, scrollPosition = 0;
  const returnStrip = document.createElement('div'); returnStrip.className='photo-return-strip'; returnStrip.hidden=true;
  returnStrip.innerHTML='<button type="button" data-return-photo>Voltar à fotografia</button><button type="button" data-return-home>Página principal</button>';
  document.querySelector('.rq-area')?.prepend(returnStrip);
  returnStrip.querySelector('[data-return-photo]').onclick=()=>reopen();
  returnStrip.querySelector('[data-return-home]').onclick=()=>home();
  document.querySelector('.brand-home')?.addEventListener('click',()=>{if(suspended&&!dialog.open)reset();});
  function showStatus(text) { status.textContent = text; status.hidden = !text; }
  function clearAnalysis() {
    analysis.hidden = true; candidates.replaceChildren(); terms.replaceChildren();
    query.value = ''; manual.hidden = true;
    dialog.classList.remove('has-results');
    analyze.textContent = 'Analisar fotografia';
    dialog.querySelector('.photo-context').open = true;
  }
  function reset() {
    generation++; controller?.abort(); image = undefined; file.value = ''; context.value = ''; preview.hidden = true;
    preview.removeAttribute('src'); showStatus(''); clearAnalysis(); analyze.disabled = true;
    empty.hidden = false; fresh.hidden = true; pick.textContent = 'Escolher fotografia'; content.scrollTop = 0; suspended = false; returnStrip.hidden=true;
  }
  function element(tag,text) {
    const node = document.createElement(tag); node.textContent = text; return node;
  }
  function home() {
    suspended = false;
    if (dialog.open) dialog.close();
    reset();
    document.querySelector('.brand-home')?.click();
  }
  function reopen() {
    if (!dialog.open) dialog.showModal();
    suspended = false;
    content.scrollTop = scrollPosition;
  }
  function suspend() {
    scrollPosition = content.scrollTop;
    suspended = true;
    if (dialog.open) dialog.close();
  }
  function doSearch(value) {
    if (!value.trim()) return;
    suspend();
    if (window.BlinkerPhotoCatalogue) window.BlinkerPhotoCatalogue.search(value.trim());
    else { input.value = value.trim(); input.dispatchEvent(new Event('input',{bubbles:true})); input.form.requestSubmit(); }
    returnStrip.hidden=false;
  }
  function renderAnalysis(data) {
    const fields = {identification:'',geometry:'Forma: ',evidence:'Observações: ',uncertainty:'Por confirmar: ',question:'Para identificar melhor: '};
    for (const [field,prefix] of Object.entries(fields)) {
      const node = dialog.querySelector('[data-'+field+']');
      node.textContent = data[field] ? prefix+data[field] : '';
      node.hidden = !data[field];
    }
    const queries = window.BlinkerPhotoCatalogue?.queries({...data,context:context.value}) || (Array.isArray(data.queries) ? data.queries : []).filter(q => typeof q.term === 'string').slice(0,8);
    const groups = window.BlinkerPhotoCatalogue?.lookup(queries);
    const count = (groups || []).reduce((n,g)=>n + g.entries.length, 0);
    dialog.querySelector('[data-result-count]').textContent = count ? count + (count===1?' resultado':' resultados') : '';
    if (!groups?.length) candidates.append(element('p',groups === null ? 'O índice ainda está a carregar. Experimenta pesquisar um dos termos abaixo.' : 'Não encontrámos correspondências para estes termos sem retirar palavras. A peça completa pode não estar no catálogo; confirma os componentes ou experimenta outro termo.'));
    for (const group of groups || []) {
      const section = element('section','');
      section.className = 'photo-match-group';
      const domainNames={pneumatic:'pneumática',electrical:'eletricidade',hydraulic:'hidráulica',mechanical:'mecânica',fastening:'fixação',lighting:'iluminação',chemical:'químicos',tools:'ferramentas'};
      section.append(element('strong',(group.catalogueHypothesis ? 'Hipótese do catálogo a comparar: ' : group.kind === 'related' ? 'Componente ou artigo relacionado: ' : 'Pesquisa possível: ')+group.term+(domainNames[group.domain] ? ' · '+domainNames[group.domain] : '')));
      for (const item of group.entries) {
        const card = element('button','');
        card.type = 'button'; card.className = 'photo-match-card';
        const illustration = element('span',''); illustration.className = 'photo-match-image';
        if (window.BlinkerPhotoCatalogue?.illustrate(item.ref,illustration)) card.append(illustration);
        const copy=element('span',''); copy.className='photo-match-copy';
        copy.append(element('b',item.ref),element('span',item.name));
        const source = item.sources.slice(0,2).map(s => s.name+' · pág. '+s.page).join(' / ');
        copy.append(element('small',source || 'Índice de referências · página por confirmar'));
        card.append(copy,element('span','›'));
        card.lastElementChild.className='photo-chevron'; card.lastElementChild.setAttribute('aria-hidden','true');
        card.onclick = () => { suspend(); if (!window.BlinkerPhotoCatalogue.open(item.ref,{onReturn:reopen,onHome:home})) reopen(); };
        section.append(card);
      }
      if (group.count > group.entries.length) {
        const more = element('button','Pesquisar termo no catálogo geral'); more.type = 'button';
        more.onclick = () => doSearch(group.term); section.append(more);
      }
      candidates.append(section);
    }
    for (const entry of queries) {
      const chip = element('button',entry.term); chip.type = 'button'; chip.onclick = () => doSearch(entry.term); terms.append(chip);
    }
    query.value = queries[0]?.term || ''; manual.hidden = false;
    analysis.hidden = false; dialog.classList.add('has-results');
    dialog.querySelector('.photo-context').open = false;
    analyze.textContent = 'Analisar novamente';
    showStatus(data.identification ? '' : 'Não foi possível identificar com segurança.');
    if (!data.identification) dialog.querySelector('[data-identification]').textContent='Identificação por confirmar';
    dialog.querySelector('[data-identification]').hidden=false;
    content.scrollTop = 0;
  }
  button.onclick = () => { if (suspended && image) reopen(); else { reset(); dialog.showModal(); } };
  dialog.querySelector('[data-home]').onclick = home;
  dialog.addEventListener('cancel', event=>{event.preventDefault();home();});
  pick.onclick = () => file.click();
  fresh.onclick = () => { reset(); file.click(); };
  file.onchange = async () => {
    const selected = file.files[0], id = ++generation;
    controller?.abort(); image = undefined; preview.hidden = true; empty.hidden = false; fresh.hidden = true; pick.textContent = 'Escolher fotografia'; clearAnalysis();
    analyze.disabled = true; showStatus('');
    if (!selected) return;
    if (selected.size > 20000000) { showStatus('Escolhe uma fotografia até 20 MB.'); return; }
    const url = URL.createObjectURL(selected);
    try {
      const photo = new Image(); photo.src = url; await photo.decode();
      if (id !== generation) return;
      const scale = Math.min(1, 1800 / Math.max(photo.naturalWidth, photo.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(photo.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(photo.naturalHeight * scale));
      canvas.getContext('2d').drawImage(photo, 0, 0, canvas.width, canvas.height);
      image = canvas.toDataURL('image/jpeg', 0.88);
      if (image.length > 1700000) image = canvas.toDataURL('image/jpeg', 0.7);
      if (image.length > 1700000) {
        canvas.width = Math.round(canvas.width * 0.7); canvas.height = Math.round(canvas.height * 0.7);
        canvas.getContext('2d').drawImage(photo, 0, 0, canvas.width, canvas.height);
        image = canvas.toDataURL('image/jpeg',0.75);
      }
      preview.src = image; preview.hidden = false; empty.hidden = true; fresh.hidden = false; pick.textContent = 'Alterar fotografia'; analyze.disabled = false;
    } catch { if (id === generation) showStatus('Não foi possível abrir a imagem. Experimenta uma fotografia JPEG ou PNG.'); }
    finally { URL.revokeObjectURL(url); }
  };
  analyze.onclick = async () => {
    if (!image) return;
    if (!navigator.onLine) { showStatus('A análise precisa de internet.'); return; }
    const id = generation; controller?.abort(); controller = new AbortController();
    clearAnalysis(); analyze.disabled = true; analyze.textContent = 'A analisar…'; showStatus('A identificar a peça e a procurar artigos Blinker…');
    try {
      const response = await fetch('/api/photo-search', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image,context:context.value}),signal:controller.signal});
      if (!response.ok) throw Error();
      const data = await response.json();
      if (id !== generation) return;
      renderAnalysis(data);
    } catch {
      if (id === generation) { showStatus('A análise está indisponível. Tenta novamente ou pesquisa manualmente.'); manual.hidden = false; analyze.textContent = 'Analisar novamente'; }
    } finally { if (id === generation) analyze.disabled = false; }
  };
  search.onclick = () => doSearch(query.value);
})();
