/* Answers from the Blinker catalogue and its verified application rules. */
(function (root) {
  'use strict';

  const action = /^(?:lavar|limpar|pintar|tirar|eliminar|remover|retirar|vedar|selar|soltar|desapertar|proteger|tratar|furar|lixar|desengordurar|lubrificar|restaurar|colar|polir|impermeabilizar|desinfetar|fixar|cortar|reparar|desbloquear|desmontar)\s+\S/;
  const questionStart = /^(?:como|quanto|qual|quais|que produto|o que|onde|quando|por que|porque|para que|posso|pode[- ]se|serve|funciona|da para|tem de|tenho de|e compativel|recomendas|aconselhas|sugeres)\b/;
  const questionAfterProduct = /\b(?:serve para que|para que serve|como (?:se )?(?:usa|utiliza|aplica|usar|utilizar|aplicar)|quanto custa)\s*$/;
  const shortQuestion = /^(?:e\s+)?(?:(?:o\s+)?precos?|(?:a\s+)?diluicao)$/;
  const washMethod = /^(?:e\s+)?(?:para\s+)?(?:lavagem\s+)?(a mao|manual|automatic[ao]|com espuma|a seco|sem agua|pre[- ]lavagem)$/;
  const vehicle = /\b(?:carros?|auto|automove(?:l|is)|viaturas?|veiculos?|carrocarias?|coches?)\b/;

  function isQuestion(normalize, value, previous) {
    const text = normalize(value).replace(/[.!?]+$/, '')
      .replace(/^(?:ola|bom dia|boa tarde)[,! ]+/, '').trim();
    const intent = text.replace(/^(?:(?:eu\s+)?(?:quero|preciso|pretendo|gostava|necessito)(?:\s+de)?\s+|(?:um\s+)?produto\s+para\s+)/, '');
    return questionStart.test(text) || questionAfterProduct.test(text) || /^e\s+(?:como|quanto|qual|quais)\b/.test(text)
      || action.test(intent) || Boolean(previous && shortQuestion.test(text))
      || (washMethod.test(text) && vehicle.test(previous?.query ?? ''));
  }

  function createReply(engine, products, quickSearch, objective) {
    const normalize = engine.normalize;
    const search = objective.createSearch(normalize, products);
    const byReference = new Map(products.map(product => [String(product[0]), product]));

    return function reply(question, previous, accept) {
      const text = normalize(question).replace(/[.!?]+$/, '')
        .replace(/^(?:ola|bom dia|boa tarde)[,! ]+/, '').trim();
      const subject = text.replace(/^(?:(?:qual (?:e )?o preco d[oa]|quanto custa|mostra|para que serve|como (?:se )?(?:usa|utiliza|aplica))\s+)/, '')
        .replace(questionAfterProduct, '').trim()
        .replace(/^(?:(?:a |o )?(?:referencia|ref)\.?\s+|(?:o |a )(?=\d))/, '');
      const reference = subject.match(/^\d{4,}$/)?.[0];
      if (reference) {
        const product = byReference.get(reference);
        return product && (!accept || accept(product))
          ? { message: 'Encontrei esta referência no catálogo.', entries: [product], evidence: new Map() }
          : { message: 'Não encontrei essa referência no catálogo.', entries: [] };
      }

      if (/^(?:e\s+)?(?:o\s+)?(?:precos?|quanto custa[m]?|qual (?:e )?o preco)$/.test(text)) {
        return previous?.entries.length
          ? { ...previous, message: 'Estes são os PVP sem IVA indicados no catálogo.' }
          : { message: 'Indica o produto ou a referência para eu consultar o preço.', entries: [] };
      }

      if (/^(?:e\s+)?(?:como (?:se )?(?:usa|utiliza|aplica|dilui|usar|utilizar|aplicar|diluir)|(?:(?:qual (?:e )?)?a )?diluicao)$/.test(text) && previous?.usage) {
        return { ...previous, message: 'Segue a indicação de utilização do catálogo.' };
      }

      const query = subject.replace(/^(?:que produto|qual (?:e )?(?:o )?(?:melhor )?produto) (?:(?:uso|utilizo|devo usar|devo utilizar) )?para /, '')
        .replace(/^(?:o que|que produtos?|qual (?:e )?(?:o )?produto) (?:posso|devo|podemos) (?:usar|utilizar|aplicar)(?: para)?\s+/, '')
        .replace(/^(?:como )?(?:posso|devo) (?=(?:lavar|limpar|pintar|tirar|remover|eliminar)\b)/, '')
        .replace(/^(?:(?:ola|bom dia|boa tarde)[,! ]+)?(?:(?:o que|que(?: produto)?|qual(?: o produto)?) (?:me )?(?:recomendas?|aconselhas?|sugeres?) (?:para )?|(?:podes |pode )?(?:recomendar|aconselhar|sugerir) (?:um produto )?(?:para )?)/, '')
        .replace(/\bpor favor\b/g, '').trim();
      if (!query) return { message: 'Diz-me o que queres fazer ou indica o nome ou a referência do produto.', entries: [] };

      const method = washMethod.exec(query)?.[1];
      const followUp = method && vehicle.test(previous?.query ?? '');
      const lookup = followUp ? 'lavar carro ' + method : query;
      const result = search(lookup, accept);
      const terms = objective.terms(normalize, lookup);
      const nameQuery = objective.terms(normalize, query).join(' ');
      const looksLikeProduct = !isQuestion(normalize, query);
      const named = !result.results.length && looksLikeProduct && nameQuery ? quickSearch(nameQuery, accept) : null;
      const matched = result.results.length ? result.results : named && !named.ignored.length ? named.results : [];
      const confirmed = result.evidence.size > 0;
      const entries = confirmed || /\b(?:etiquetas?|rotulos?)\b/.test(lookup)
        ? matched
        : matched.filter(product => !/^(?:etiqueta|rotulo)\b/.test(normalize(product[1])));
      const message = result.guidance?.message ?? (confirmed
        ? 'Encontrei estas opções para o teu objetivo.'
        : entries.length ? 'Encontrei correspondências pelo nome. Consulta a ficha para confirmar a aplicação.'
          : 'Indica, se souberes, a superfície, a medida ou a referência para eu afinar a pesquisa.');
      return { message, entries, evidence: result.evidence, usage: result.guidance?.usage, query: lookup, terms: confirmed ? [] : terms };
    };
  }

  function productsFromPages(pages, products, terms) {
    const byReference = new Map(products.map(product => [String(product[0]), product]));
    const entries = [];
    const evidence = new Map();
    for (const page of pages) {
      for (const ref of page.references) {
        const product = byReference.get(ref);
        if (!product || evidence.has(ref)) continue;
        const name = terms(product[1]);
        if (['etiqueta', 'rotulo'].includes(name[0]) &&
          !page.requested.some(word => word === 'etiqueta' || word === 'rotulo')) continue;
        const identifiers = page.requested.filter(word => /^(?:ral)?\d/.test(word));
        if (!identifiers.every(word => word === ref || name.includes(word))) continue;
        // A shared page can describe unrelated products. Require the product name to cover the
        // matching heading terms, or rely on a page with a single reference and a relevant heading.
        const matchingName = page.requested.every(word => name.includes(word)) ||
          (page.score >= 2 && page.headingMatches.every(word => name.includes(word)));
        if (!matchingName && (page.references.length !== 1 || page.score === 0)) continue;
        entries.push(product);
        evidence.set(ref, page);
      }
    }
    return { entries, evidence };
  }

  const api = { createReply, isQuestion, productsFromPages };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CatalogueChat = api;
})(typeof globalThis === 'object' ? globalThis : this);
