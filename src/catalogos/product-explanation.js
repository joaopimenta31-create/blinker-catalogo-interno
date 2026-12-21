window.BlinkerProductExplanation = (() => {
  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  }

  function button(ref) {
    const control = element('button', 'product-ai-button', 'IA');
    control.type = 'button';
    control.setAttribute('aria-label', 'Explicação IA da referência ' + ref);
    return control;
  }

  let stopAudio;

  function addAudioControl(panel, explanation) {
    const listen = element('button', 'product-ai-button', 'Ouvir descrição');
    listen.type = 'button';
    const feedback = element('p', '', '');
    feedback.setAttribute('role', 'status');
    feedback.hidden = true;
    panel.append(listen, feedback);

    let recording;
    let stopListening;

    listen.onclick = async () => {
      if (stopListening) {
        stopListening();
        return;
      }

      stopAudio?.();
      feedback.hidden = true;
      const request = new AbortController();
      let audio;
      let url;
      let playbackTimer;
      const observer = new MutationObserver(() => {
        if (!panel.isConnected || !panel.getClientRects().length) stop();
      });

      stopListening = stopAudio = stop;
      listen.textContent = recording ? 'A iniciar áudio…' : 'A preparar áudio…';
      observer.observe(panel.closest('#modal, dialog') || panel.parentElement, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['class', 'style', 'hidden', 'open'],
      });
      window.addEventListener('pagehide', stop);
      try {
        if (!recording) {
          const response = await fetch('/api/product-explanation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mode: 'speech', explanation }),
            signal: AbortSignal.any([request.signal, AbortSignal.timeout(27000)]),
          });
          if (!response.ok || !response.headers.get('Content-Type')?.startsWith('audio/')) {
            throw new Error('Áudio indisponível');
          }
          const blob = await response.blob();
          if (!blob.size) throw new Error('Áudio vazio');
          if (stopListening !== stop) return;
          recording = blob;
        }

        listen.textContent = 'A iniciar áudio…';
        url = URL.createObjectURL(recording);
        audio = new Audio(url);
        audio.onplaying = () => {
          clearTimeout(playbackTimer);
          listen.textContent = 'Parar leitura';
        };
        audio.onended = stop;
        audio.onerror = () => showError();
        playbackTimer = setTimeout(() => showError(), 8000);
        await audio.play();
      } catch (error) {
        if (error.name === 'NotAllowedError' && recording) {
          showError('Áudio pronto. Toca em «Ouvir descrição» para reproduzir.');
        } else {
          showError();
        }
      }

      function stop() {
        if (stopListening !== stop) return;
        stopAudio = undefined;
        stopListening = undefined;
        request.abort();
        clearTimeout(playbackTimer);
        observer.disconnect();
        window.removeEventListener('pagehide', stop);
        if (audio) {
          audio.onplaying = audio.onended = audio.onerror = null;
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
        }
        if (url) URL.revokeObjectURL(url);
        listen.textContent = 'Ouvir descrição';
      }

      function showError(message) {
        if (stopListening !== stop) return;
        stop();
        if (!message) recording = undefined;
        feedback.hidden = false;
        feedback.textContent = message || 'Não foi possível reproduzir a descrição. Toca novamente para tentar.';
      }
    };
  }

  function attach(heading, [ref, title], preferredPage) {
    const action = button(ref);
    const line = element('div', 'product-ai-reference', '');
    line.append(element('span', '', ref), action);
    const panel = element('section', 'product-ai-panel', '');
    panel.hidden = true;
    const label = element('h4', '', 'Explicação IA');
    const status = element('p', '', '');
    status.setAttribute('role', 'status');
    panel.append(label, status);
    heading.after(line, panel);
    const lighting = maintenanceLightingArticle(ref);
    if (lighting) addAudioControl(line, maintenanceLightingEvidence(lighting));
    action.setAttribute('aria-expanded', 'false');
    let complete = false, retry = false;

    action.onclick = async () => {
      panel.hidden = !panel.hidden && !retry;
      retry = false;
      action.setAttribute('aria-expanded', String(!panel.hidden));
      if (panel.hidden || complete) return;
      action.disabled = true;
      status.textContent = 'A ler a descrição do catálogo…';
      try {
        const { text, source, blocked } = await productExplanationEvidence(ref, preferredPage);
        const description = String(title || '').trim().slice(0, 400);
        if (blocked || (!text && (description === ref ||
            !/\p{L}/u.test(description) ||
            /^(Descrição indisponível|Consultar o texto do catálogo abaixo)$/.test(description)))) {
          status.textContent = blocked
            ? 'A documentação desta referência precisa de confirmação.'
            : 'A ficha ainda não tem descrição suficiente para explicar este produto.';
          complete = true;
          return;
        }
        if (!panel.isConnected) return;
        const response = await fetch('/api/product-explanation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ref, description, text: text.slice(0, 6000) }),
          signal: AbortSignal.timeout(20000),
        });
        if (!response.ok) throw new Error('Explicação indisponível');
        const { explanation } = await response.json();
        if (typeof explanation !== 'string' || !explanation.trim()) throw new Error('Explicação vazia');
        status.textContent = explanation;
        panel.append(element('p', 'product-ai-source', 'Fonte · ' + (source || 'Designação do artigo')));
        addAudioControl(panel, explanation.trim());
        complete = true;
      } catch {
        status.textContent = 'A explicação está temporariamente indisponível. Toca novamente em IA para tentar.';
        retry = true;
      } finally {
        action.disabled = false;
      }
    };
    return action;
  }

  return { button, attach };
})();
