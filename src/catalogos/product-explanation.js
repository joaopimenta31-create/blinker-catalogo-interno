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
        if (!explanation) throw new Error('Explicação vazia');
        status.textContent = explanation;
        panel.append(element('p', 'product-ai-source', 'Fonte · ' + (source || 'Designação do artigo')));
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
