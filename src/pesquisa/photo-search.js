(() => {
  const button = document.querySelector('.rq-photo');
  const input = document.getElementById('rq-q');
  if (!button || !input) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'blinker-photo-dialog';
  dialog.innerHTML = '<h2>Pesquisa por fotografia</h2><p>Fotografa a peça ou embalagem, sem rostos, matrículas ou dados de clientes. A imagem será enviada à IA apenas ao carregar em Analisar.</p><label>Fotografia<input type="file" accept="image/*"></label><img alt="Fotografia selecionada" hidden><p role="status"></p><label hidden>Pesquisa sugerida (confirma ou corrige)<input type="text" maxlength="100"></label><div><button type="button" data-analyze disabled>Analisar</button><button type="button" data-search hidden>Pesquisar</button><button type="button" data-close>Fechar</button></div><small>A fotografia não confirma medidas, referências ou compatibilidade. Confirma sempre no catálogo.</small>';
  document.body.append(dialog);
  const file = dialog.querySelector('input[type=file]'), preview = dialog.querySelector('img');
  const status = dialog.querySelector('[role=status]'), query = dialog.querySelector('input[type=text]');
  const analyze = dialog.querySelector('[data-analyze]'), search = dialog.querySelector('[data-search]');
  let image, generation = 0, controller;
  function reset() {
    generation++; controller?.abort(); image = undefined; file.value = ''; preview.hidden = true;
    preview.removeAttribute('src'); status.textContent = ''; query.value = ''; query.parentElement.hidden = true;
    search.hidden = true; analyze.disabled = true;
  }
  button.onclick = () => { reset(); dialog.showModal(); };
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  dialog.addEventListener('close', reset);
  file.onchange = async () => {
    const selected = file.files[0], id = ++generation;
    controller?.abort(); image = undefined; preview.hidden = true; search.hidden = true; query.parentElement.hidden = true;
    analyze.disabled = true; status.textContent = '';
    if (!selected) return;
    if (selected.size > 20000000) { status.textContent = 'Escolhe uma fotografia até 20 MB.'; return; }
    const url = URL.createObjectURL(selected);
    try {
      const photo = new Image(); photo.src = url; await photo.decode();
      if (id !== generation) return;
      const scale = Math.min(1, 1200 / Math.max(photo.naturalWidth, photo.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(photo.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(photo.naturalHeight * scale));
      canvas.getContext('2d').drawImage(photo, 0, 0, canvas.width, canvas.height);
      image = canvas.toDataURL('image/jpeg', 0.8);
      preview.src = image; preview.hidden = false; analyze.disabled = false;
    } catch { if (id === generation) status.textContent = 'Não foi possível abrir a imagem. Experimenta uma fotografia JPEG ou PNG.'; }
    finally { URL.revokeObjectURL(url); }
  };
  analyze.onclick = async () => {
    if (!image) return;
    if (!navigator.onLine) { status.textContent = 'A análise precisa de internet.'; return; }
    const id = generation; controller?.abort(); controller = new AbortController();
    analyze.disabled = true; status.textContent = 'A analisar a fotografia…';
    try {
      const response = await fetch('/api/photo-search', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image}),signal:controller.signal});
      if (!response.ok) throw Error();
      const data = await response.json();
      if (id !== generation) return;
      query.value = typeof data.query === 'string' ? data.query : '';
      query.parentElement.hidden = false; search.hidden = false;
      status.textContent = query.value ? 'Confirma a sugestão antes de pesquisar.' : 'Não foi possível identificar com segurança. Escreve o tipo de produto.';
      query.focus();
    } catch { if (id === generation) status.textContent = 'A análise está indisponível. Tenta novamente ou pesquisa manualmente.'; }
    finally { if (id === generation) analyze.disabled = false; }
  };
  search.onclick = () => {
    if (!query.value.trim()) return;
    const value = query.value.trim(); dialog.close(); input.value = value;
    input.dispatchEvent(new Event('input',{bubbles:true})); input.form.requestSubmit();
  };
})();
