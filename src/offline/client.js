(() => {
  if (!('serviceWorker' in navigator) || !('caches' in window)) return;
  const menu = document.querySelector('.sx-menu-list');
  if (!menu) return;
  const choices = [
    ['base','Base de produtos e preços'],['auto-geral','Catálogo Auto Geral'],
    ['auto-pequeno-material','Catálogo Auto Pequeno Material'],['manutencao-geral','Catálogo Manutenção Geral'],
    ['manutencao-pequeno-material','Catálogo Manutenção Pequeno Material'],['veiculos-industriais','Veículos Industriais'],
    ['promocoes','Promoções'],['outros','Restantes catálogos']
  ];
  const entry=document.createElement('button'); entry.type='button'; entry.textContent='Modo offline'; menu.append(entry);
  const dialog=document.createElement('dialog'); dialog.className='blinker-offline-dialog';
  dialog.innerHTML='<header><h2>Modo offline</h2><button type="button" data-close aria-label="Fechar">×</button></header>'+
    '<p>Escolhe o que queres guardar neste dispositivo. Mantém o site aberto durante a transferência.</p>'+
    '<fieldset><legend>Descarregar</legend><div data-groups></div></fieldset>'+
    '<label class="blinker-offline-wifi"><input type="checkbox" data-wifi checked> Atualizar automaticamente por Wi-Fi</label>'+
    '<p data-connection class="blinker-offline-muted"></p><p data-size class="blinker-offline-muted"></p>'+
    '<p class="blinker-offline-security"><strong>Dispositivo pessoal autorizado:</strong> os produtos, preços, páginas e folhetos selecionados ficam guardados localmente e podem ser acessíveis sem sessão. Apaga a cópia antes de partilhar o dispositivo. Os preços e promoções podem ficar desatualizados.</p>'+
    '<p role="status" aria-live="polite"></p><progress hidden max="100" value="0"></progress>'+
    '<div class="blinker-offline-actions"><button type="button" data-save>Guardar / atualizar</button><button type="button" data-pause hidden>Pausar</button>'+
    '<button type="button" data-cancel hidden>Descartar transferência</button><button type="button" data-delete>Apagar cópia offline</button></div>'+
    '<p class="blinker-offline-muted">Os PDF originais privados e a IA continuam a precisar de ligação, exceto os folhetos e Top Vendas expressamente guardados para leitura local.</p>';
  document.body.append(dialog);
  const groups=dialog.querySelector('[data-groups]'), wifi=dialog.querySelector('[data-wifi]');
  const status=dialog.querySelector('[role=status]'), progress=dialog.querySelector('progress');
  const save=dialog.querySelector('[data-save]'), pause=dialog.querySelector('[data-pause]'), cancel=dialog.querySelector('[data-cancel]'), remove=dialog.querySelector('[data-delete]');
  const connectionText=dialog.querySelector('[data-connection]'), sizeText=dialog.querySelector('[data-size]');
  const controls=new Map(), sizes=new Map();
  for (const [id,label] of choices) {
    const row=document.createElement('label'), check=document.createElement('input'), name=document.createElement('span'), size=document.createElement('small');
    check.type='checkbox'; check.checked=true; check.disabled=id==='base'; check.addEventListener('change',updateSize);
    name.textContent=label; size.textContent=''; row.append(check,name,size); groups.append(row);
    controls.set(id,{check,size});
  }
  let worker, saved, staged, running=false, paused=false, lastCheck=0, settingsLoaded=false;
  const selected=()=>choices.map(([id])=>id).filter(id=>controls.get(id).check.checked);
  const mb=bytes=>bytes>=1e9?(bytes/1e9).toLocaleString('pt-PT',{maximumFractionDigits:2})+' GB':
    (bytes/1e6).toLocaleString('pt-PT',{maximumFractionDigits:1})+' MB';
  const realWifi=()=>navigator.onLine && navigator.connection?.type==='wifi';
  function updateConnection() {
    connectionText.textContent=!navigator.onLine?'Sem Internet.':realWifi()?'Wi-Fi detetado.':
      navigator.connection?.type==='cellular'?'Dados móveis: a atualização automática fica em pausa.':
      'O navegador não identifica Wi-Fi. Usa a atualização manual quando estiveres ligado por Wi-Fi.';
  }
  function updateSize() {
    const list=selected().map(id=>sizes.get(id));
    if (!list.some(Boolean)) return;
    const bytes=list.reduce((sum,g)=>sum+(g?.bytes||0),0);
    sizeText.textContent='Estimativa: '+mb(bytes)+(list.some(g=>g?.extra)?' + folhetos/Top Vendas':'')+'. É necessário espaço livre adicional durante uma atualização.';
  }
  function applyGroups(data) {
    for(const g of data||[]) {
      sizes.set(g.id,g);
      const item=controls.get(g.id);
      if(item) item.size.textContent=g.count ? mb(g.bytes)+(g.extra?' + PDF/dados':'') : 'Sem ficheiros nesta edição';
    }
    updateSize();
  }
  async function getWorker(register) {
    let reg=await navigator.serviceWorker.getRegistration('/');
    if(register) {
      reg=await navigator.serviceWorker.register('/blinker-offline-worker.js',{scope:'/',updateViaCache:'none'});
      await reg.update().catch(()=>{});
      const candidate=reg.installing||reg.waiting;
      if(candidate && candidate.state!=='activated') await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error('Não foi possível ativar o modo offline. Reabre o site.')),30000);
        const change=()=>{
          if(candidate.state==='activated'||candidate.state==='redundant'){clearTimeout(timeout);resolve();}
        };
        candidate.addEventListener('statechange',change); change();
      });
    }
    if(!reg) return null;
    if(!reg.active) reg=await navigator.serviceWorker.ready;
    return reg.active;
  }
  function message(target,command) {
    return new Promise((resolve,reject)=>{
      const channel=new MessageChannel();
      const timer=setTimeout(()=>{channel.port1.close();reject(Error('A operação demorou demasiado. Podes retomá-la.'));},120000);
      channel.port1.onmessage=({data})=>{clearTimeout(timer);channel.port1.close();data.ok?resolve(data):reject(Error(data.error));};
      target.postMessage(command,[channel.port2]);
    });
  }
  function renderState() {
    progress.hidden=!staged;
    if(staged){progress.max=staged.total||1;progress.value=staged.done;}
    cancel.hidden=!staged||running; pause.hidden=!running;
    save.disabled=running||!navigator.onLine; remove.disabled=running||!saved&&!staged;
    wifi.disabled=running;
    for(const [id,{check}] of controls) check.disabled=running||id==='base';
    if (running) return;
    if(staged) status.textContent='Transferência em pausa: '+staged.done+' de '+staged.total+' recursos. Podes retomar.';
    else if(saved) status.textContent='Cópia guardada em '+new Date(saved.savedAt).toLocaleString('pt-PT')+'. Confirma a atualidade dos preços.';
    else status.textContent='Ainda não existe uma cópia offline.';
    updateNotice();
  }
  function loadSettings(data) {
    saved=data.state||null; staged=data.stage||null;
    const settings=staged||saved;
    if(settings?.selected&&!settingsLoaded){
      for(const [id,{check}] of controls) check.checked=id==='base'||settings.selected.includes(id);
      wifi.checked=settings.wifi!==false; settingsLoaded=true;
    }
    applyGroups(saved?.groups);
    renderState();
  }
  async function info() {
    if(!navigator.onLine) return;
    try {
      const response=await fetch('/offline-manifest.json',{cache:'no-store',credentials:'same-origin'});
      if(response.ok) {
        const data=await response.json();
        applyGroups(data.groups.map(g=>({...g,count:g.resources.length,extra:g.resources.some(r=>r.kind)})));
      }
    } catch {}
  }
  async function run(automatic=false) {
    if(running||!navigator.onLine||automatic&&!realWifi()) return;
    if(!automatic){
      if(!confirm('Guardar informação comercial e folhetos neste dispositivo pessoal? A cópia poderá ser consultada sem sessão. Usa Wi-Fi para evitar dados móveis.')) return;
      navigator.storage?.persist?.().catch(()=>{});
    }
    running=true; paused=false; renderState(); status.textContent='A preparar o descarregamento…';
    try {
      worker=await getWorker(true);
      const ids=automatic?(staged?.selected||saved?.selected):selected();
      let result=await message(worker,{type:'prepare',selected:ids,wifi:automatic?true:wifi.checked,automatic});
      while(result.stage&&!paused){
        staged=result.stage; renderState();
        status.textContent='A guardar '+staged.done+' de '+staged.total+' recursos · '+mb(staged.bytes||0);
        if(automatic&&!realWifi()) {paused=true;break;}
        result=await message(worker,'step');
      }
      if(result.state) {saved=result.state;staged=null;settingsLoaded=true;}
      else if(result.stage) staged=result.stage;
      running=false; renderState();
    } catch(error) {
      running=false;
      try {if(worker) {const result=await message(worker,'status');saved=result.state||saved;staged=result.stage||staged;}} catch {}
      renderState(); status.textContent=error.message+' A cópia anterior, se existir, mantém-se disponível.';
    }
    updateNotice();
  }
  entry.onclick=async()=>{
    document.querySelector('.sx-menu')?.close(); dialog.showModal();
    updateConnection();
    if(running) return;
    status.textContent='A verificar…';
    try {worker=await getWorker(false); if(worker) loadSettings(await message(worker,'status')); else renderState();}
    catch {renderState(); status.textContent='Não foi possível verificar a cópia.';}
    info();
  };
  save.onclick=()=>run(false);
  pause.onclick=()=>{paused=true;status.textContent='A terminar o lote atual…';};
  cancel.onclick=async()=>{if(!confirm('Descartar apenas a transferência em curso?')) return;
    try {await message(worker,'cancel');staged=null;renderState();}catch(e){status.textContent=e.message;}};
  remove.onclick=async()=>{if(!confirm('Apagar os catálogos, preços e imagens guardados neste dispositivo?')) return;
    try {if(worker)await message(worker,'clear');saved=staged=null;renderState();}catch(e){status.textContent=e.message;}};
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  const notice=document.createElement('p'); notice.className='blinker-offline-notice';
  notice.setAttribute('role','status');
  document.querySelector('.rq-bar')?.after(notice);
  function updateNotice(){
    notice.hidden=navigator.onLine&&!running;
    notice.textContent=running?'A atualizar a cópia offline…':saved?
      'Sem Internet · cópia de '+new Date(saved.savedAt).toLocaleDateString('pt-PT')+'; confirma preços e promoções.':
      'Sem Internet · ainda não existe uma cópia offline completa.';
  }
  async function maybeAuto(){
    updateConnection(); updateNotice(); save.disabled=running||!navigator.onLine;
    if(!realWifi()||running||document.hidden||Date.now()-lastCheck<300000) return;
    lastCheck=Date.now();
    try{
      worker=await getWorker(false);
      if(!worker)return;
      const result=await message(worker,'status');
      loadSettings(result);
      if((staged?.wifi||saved?.wifi)&&!dialog.open) await run(true);
    } catch {}
  }
  window.addEventListener('online',maybeAuto);
  window.addEventListener('offline',()=>{updateConnection();updateNotice();save.disabled=true;});
  navigator.connection?.addEventListener?.('change',maybeAuto);
  document.addEventListener('visibilitychange',maybeAuto);
  setInterval(maybeAuto,300000);
  updateConnection();updateNotice();
  getWorker(false).then(async w=>{if(w){worker=w;loadSettings(await message(w,'status'));}await maybeAuto();}).catch(()=>{});
})();
