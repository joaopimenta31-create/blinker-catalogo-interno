(() => {
  if (!('serviceWorker' in navigator) || !('caches' in window)) return;
  const menu = document.querySelector('.sx-menu-list');
  if (!menu) return;
  const entry = document.createElement('button'); entry.type = 'button'; entry.textContent = 'Modo offline';
  menu.append(entry);
  const dialog = document.createElement('dialog'); dialog.className = 'blinker-photo-dialog';
  dialog.innerHTML = '<h2>Modo offline</h2><p>Guarda neste dispositivo o índice de produtos, a tarifa e os recursos necessários à pesquisa. As páginas de catálogo consultadas depois ficam disponíveis até ao limite local; PDFs privados e análise IA precisam de internet.</p><p><strong>Usa apenas num dispositivo pessoal protegido.</strong> A cópia local pode continuar acessível sem sessão enquanto estiver sem internet. Apaga-a antes de partilhar o dispositivo.</p><p role="status"></p><div><button type="button" data-analyze>Guardar / atualizar</button><button type="button" data-delete>Apagar cópia offline</button><button type="button" data-close>Fechar</button></div>';
  document.body.append(dialog);
  const status = dialog.querySelector('[role=status]'), save = dialog.querySelector('[data-analyze]'), remove = dialog.querySelector('[data-delete]');
  let worker;
  async function getWorker(register) {
    let registration = await navigator.serviceWorker.getRegistration('/');
    if (!registration && register) registration = await navigator.serviceWorker.register('/blinker-offline-worker.js', {scope:'/'});
    if (!registration) return null;
    if (!registration.active) registration = await navigator.serviceWorker.ready;
    return registration.active;
  }
  function message(worker, command) {
    return new Promise((resolve,reject) => {
      const channel = new MessageChannel();
      const timer = setTimeout(() => reject(Error('A operação demorou demasiado. Verifica a ligação.')),180000);
      channel.port1.onmessage = ({data}) => { clearTimeout(timer); data.ok ? resolve(data.state) : reject(Error(data.error)); };
      worker.postMessage(command,[channel.port2]);
    });
  }
  function showState(data) {
    status.textContent = data ? 'Cópia guardada em ' + new Date(data.savedAt).toLocaleString('pt-PT') + '. Os preços podem estar desatualizados.' : 'Ainda não existe uma cópia offline.';
    remove.disabled = !data;
  }
  entry.onclick = async () => {
    document.querySelector('.sx-menu')?.close(); dialog.showModal();
    status.textContent = 'A verificar…'; save.disabled = true; remove.disabled = true;
    try { worker = await getWorker(false); showState(worker ? await message(worker,'status') : null); }
    catch { status.textContent = 'Não foi possível verificar a cópia.'; }
    finally { save.disabled = false; }
  };
  save.onclick = async () => {
    if (!navigator.onLine) { status.textContent = 'Liga-te à internet para descarregar.'; return; }
    save.disabled = remove.disabled = true; status.textContent = 'A guardar produtos, preços e recursos. Mantém a página aberta…';
    try { worker = await getWorker(true); showState(await message(worker,'save')); }
    catch (error) { status.textContent = 'Não foi possível guardar a cópia. ' + error.message; }
    finally { save.disabled = false; remove.disabled = false; }
  };
  remove.onclick = async () => {
    save.disabled = remove.disabled = true;
    try { if (worker) await message(worker,'clear'); showState(null); }
    catch { status.textContent = 'Não foi possível apagar. Tenta novamente.'; remove.disabled = false; }
    finally { save.disabled = false; }
  };
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  const notice = document.createElement('p'); notice.className = 'blinker-offline-notice';
  notice.setAttribute('role','status'); notice.textContent = 'Sem internet · preços da cópia local; confirma a tarifa atual quando voltares a ligar.';
  document.querySelector('.rq-bar').after(notice);
  const update = () => { notice.hidden = navigator.onLine; };
  window.addEventListener('online',update); window.addEventListener('offline',update); update();
})();
