(() => {
  const button = document.querySelector('.rq-photo');
  const input = document.getElementById('rq-q');
  if (!button || !input) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'blinker-photo-dialog';
  dialog.innerHTML = '<h2>Pesquisa por fotografia</h2><p>Fotografa ou assinala a peça, sem rostos, matrículas ou dados de clientes. A imagem só será enviada à IA ao carregar em Analisar.</p><label>Fotografia<input type="file" accept="image/*"></label><img alt="Fotografia selecionada" hidden><label>Contexto (opcional)<input type="text" data-context maxlength="400" placeholder="Ex.: camião, circuito de ar, marca ou modelo"></label><p role="status"></p><section data-analysis hidden><h3>Identificação provável</h3><p data-identification></p><p data-geometry></p><p data-evidence></p><p data-uncertainty></p><p data-question></p><h3>Correspondências no índice Blinker</h3><p>São artigos a verificar, não equivalências confirmadas.</p><div data-candidates></div><h3>Outras pesquisas</h3><div data-terms></div></section><label hidden>Pesquisa manual (confirma ou corrige)<input type="text" data-query maxlength="100"></label><div><button type="button" data-analyze disabled>Analisar</button><button type="button" data-search hidden>Pesquisar</button><button type="button" data-close>Fechar</button></div><small>A fotografia não confirma medidas, referências ou compatibilidade. Confirma sempre no catálogo.</small>';
  document.body.append(dialog);
  const file = dialog.querySelector('input[type=file]'), preview = dialog.querySelector('img');
  const status = dialog.querySelector('[role=status]'), query = dialog.querySelector('[data-query]');
  const context = dialog.querySelector('[data-context]'), analysis = dialog.querySelector('[data-analysis]');
  const candidates = dialog.querySelector('[data-candidates]'), terms = dialog.querySelector('[data-terms]');
  const analyze = dialog.querySelector('[data-analyze]'), search = dialog.querySelector('[data-search]');
  let image, generation = 0, controller;
  function clearAnalysis() {
    analysis.hidden = true; candidates.replaceChildren(); terms.replaceChildren();
    query.value = ''; query.parentElement.hidden = true; search.hidden = true;
  }
  function reset() {
    generation++; controller?.abort(); image = undefined; file.value = ''; context.value = ''; preview.hidden = true;
    preview.removeAttribute('src'); status.textContent = ''; clearAnalysis(); analyze.disabled = true;
  }
  function element(tag,text) {
    const node = document.createElement(tag); node.textContent = text; return node;
  }
  function doSearch(value) {
    if (!value.trim()) return;
    dialog.close();
    if (window.BlinkerPhotoCatalogue) window.BlinkerPhotoCatalogue.search(value.trim());
    else { input.value = value.trim(); input.dispatchEvent(new Event('input',{bubbles:true})); input.form.requestSubmit(); }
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
    if (!groups?.length) candidates.append(element('p',groups === null ? 'O índice ainda está a carregar. Experimenta pesquisar um dos termos abaixo.' : 'Não encontrámos correspondências para estes termos sem retirar palavras. A peça completa pode não estar no catálogo; confirma os componentes ou experimenta outro termo.'));
    for (const group of groups || []) {
      const section = element('div','');
      section.className = 'photo-match-group';
      const domainNames={pneumatic:'pneumática',electrical:'eletricidade',hydraulic:'hidráulica',mechanical:'mecânica',fastening:'fixação',lighting:'iluminação',chemical:'químicos',tools:'ferramentas'};
      section.append(element('strong',(group.catalogueHypothesis ? 'Hipótese do catálogo a comparar: ' : group.kind === 'related' ? 'Componente ou artigo relacionado: ' : 'Pesquisa possível: ')+group.term+(domainNames[group.domain] ? ' · '+domainNames[group.domain] : '')));
      for (const item of group.entries) {
        const card = element('button','');
        card.type = 'button'; card.className = 'photo-match-card';
        const illustration = element('span',''); illustration.className = 'photo-match-image';
        if (window.BlinkerPhotoCatalogue?.illustrate(item.ref,illustration)) card.append(illustration);
        card.append(element('b',item.ref),element('span',item.name));
        const source = item.sources.slice(0,2).map(s => s.name+' · pág. '+s.page).join(' / ');
        card.append(element('small',source || 'Índice de referências · página por confirmar'));
        card.onclick = () => { dialog.close(); window.BlinkerPhotoCatalogue.open(item.ref); };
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
    query.value = queries[0]?.term || ''; query.parentElement.hidden = false; search.hidden = false;
    analysis.hidden = false; status.textContent = data.identification ? 'Análise concluída. Confirma a hipótese e as referências.' : 'Não foi possível identificar com segurança.';
  }
  button.onclick = () => { reset(); dialog.showModal(); };
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  dialog.addEventListener('close', reset);
  file.onchange = async () => {
    const selected = file.files[0], id = ++generation;
    controller?.abort(); image = undefined; preview.hidden = true; clearAnalysis();
    analyze.disabled = true; status.textContent = '';
    if (!selected) return;
    if (selected.size > 20000000) { status.textContent = 'Escolhe uma fotografia até 20 MB.'; return; }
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
      preview.src = image; preview.hidden = false; analyze.disabled = false;
    } catch { if (id === generation) status.textContent = 'Não foi possível abrir a imagem. Experimenta uma fotografia JPEG ou PNG.'; }
    finally { URL.revokeObjectURL(url); }
  };
  analyze.onclick = async () => {
    if (!image) return;
    if (!navigator.onLine) { status.textContent = 'A análise precisa de internet.'; return; }
    const id = generation; controller?.abort(); controller = new AbortController();
    clearAnalysis(); analyze.disabled = true; status.textContent = 'A identificar a peça e a procurar artigos Blinker…';
    try {
      const response = await fetch('/api/photo-search', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image,context:context.value}),signal:controller.signal});
      if (!response.ok) throw Error();
      const data = await response.json();
      if (id !== generation) return;
      renderAnalysis(data);
    } catch {
      if (id === generation) { status.textContent = 'A análise está indisponível. Tenta novamente ou pesquisa manualmente.'; query.parentElement.hidden = false; search.hidden = false; }
    } finally { if (id === generation) analyze.disabled = false; }
  };
  search.onclick = () => doSearch(query.value);
})();
