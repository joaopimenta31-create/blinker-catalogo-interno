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

    let stopListening;
    listen.onclick = () => {
      const speak = window.speechSynthesis;
      if (!speak || typeof window.SpeechSynthesisUtterance !== 'function') {
        feedback.hidden = false;
        feedback.textContent = 'A leitura em voz alta está indisponível neste navegador.';
        return;
      }

      if (stopListening) {
        stopListening();
        return;
      }

      stopAudio?.();
      feedback.hidden = true;
      feedback.textContent = '';
      const voices = speak.getVoices().filter(voice => voice.lang.toLowerCase() === 'pt-pt');
      const voice = voices.find(voice => voice.localService) || voices[0];
      // Short utterances avoid playback limits on some speech engines.
      const chunks = explanation.replace(/\s+/gu, ' ').match(/.{1,160}(?: |$)|\S+/gu);
      const utterances = chunks.map(chunk => {
        const utterance = new SpeechSynthesisUtterance(chunk.trim());
        utterance.lang = 'pt-PT';
        if (voice) utterance.voice = voice;
        return utterance;
      });

      const observer = new MutationObserver(() => {
        if (!panel.isConnected || !panel.getClientRects().length) stop();
      });
      utterances.at(-1).onend = finish;
      for (const utterance of utterances) utterance.onerror = showError;

      stopListening = stopAudio = stop;
      listen.textContent = 'Parar leitura';
      observer.observe(panel.closest('#modal, dialog') || panel.parentElement, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['class', 'style', 'hidden', 'open'],
      });
      window.addEventListener('pagehide', stop);
      try {
        for (const utterance of utterances) {
          if (stopAudio !== stop) break;
          speak.speak(utterance);
        }
      } catch {
        showError();
      }

      function finish() {
        if (stopAudio !== stop) return;
        stopAudio = undefined;
        stopListening = undefined;
        observer.disconnect();
        window.removeEventListener('pagehide', stop);
        listen.textContent = 'Ouvir descrição';
      }

      function stop() {
        if (stopAudio !== stop) return;
        finish();
        speak.cancel();
      }

      function showError() {
        if (stopAudio !== stop) return;
        stop();
        feedback.hidden = false;
        feedback.textContent = 'Não foi possível reproduzir a descrição. Toca novamente para tentar.';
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
