/* Answers from the Blinker catalogue and its verified application rules. */
(function (root) {
  'use strict';

  function createReply(engine, products, quickSearch, objective) {
    const normalize = engine.normalize;
    const search = objective.createSearch(normalize, products);
    const byReference = new Map(products.map(product => [String(product[0]), product]));

    return function reply(question, previous) {
      const text = normalize(question).replace(/[.!?]+$/, '').trim();
      const reference = text.match(/^(?:(?:qual o preco d[oa]|quanto custa|mostra|referencia|ref)\s+)?(\d{4,})$/)?.[1];
      if (reference) {
        const product = byReference.get(reference);
        return product
          ? { message: 'Encontrei esta referência no catálogo.', entries: [product], evidence: new Map() }
          : { message: 'Não encontrei essa referência no catálogo.', entries: [] };
      }

      if (/^(?:e\s+)?(?:o\s+)?(?:precos?|quanto custa[m]?|qual (?:e )?o preco)$/.test(text)) {
        return previous?.entries.length
          ? { ...previous, message: 'Estes são os PVP sem IVA indicados no catálogo.' }
          : { message: 'Indica o produto ou a referência para eu consultar o preço.', entries: [] };
      }

      const query = text.replace(/^(?:que produto|qual (?:o )?produto) (?:uso|utilizo|devo usar|devo utilizar) para /, '')
        .replace(/^(?:(?:ola|bom dia|boa tarde)[,! ]+)?(?:(?:o que|que(?: produto)?|qual(?: o produto)?) (?:me )?(?:recomendas?|aconselhas?|sugeres?) (?:para )?|(?:podes |pode )?(?:recomendar|aconselhar|sugerir) (?:um produto )?(?:para )?)/, '')
        .replace(/\bpor favor\b/g, '').trim();
      if (!query) return { message: 'Diz-me o que queres fazer ou indica o nome ou a referência do produto.', entries: [] };

      const method = /^(?:e\s+)?(?:para\s+)?(?:lavagem\s+)?(a mao|manual|automatic[ao]|com espuma|a seco|sem agua|pre[- ]lavagem)$/.exec(query)?.[1];
      const followUp = method && previous?.query && /\b(?:lavar|lavagem|carrocaria)\b/.test(previous.query);
      const lookup = followUp ? 'lavar carro ' + method : query;
      const result = search(lookup);
      const terms = objective.terms(normalize, lookup);
      const nameQuery = objective.terms(normalize, query).join(' ');
      const looksLikeProduct = !/\b(?:lavar|limpar|pintar|tirar|eliminar|remover|vedar|soltar|proteger|tratar|furar|lixar|desengordurar|lubrificar)\b/.test(query);
      const named = !result.results.length && looksLikeProduct && nameQuery ? quickSearch(nameQuery) : null;
      const matched = result.results.length ? result.results : named && !named.ignored.length ? named.results : [];
      const confirmed = result.evidence.size > 0;
      const entries = matched.slice(0, 5);
      const message = confirmed
        ? (matched.length > entries.length ? 'Encontrei estas opções para o teu objetivo. Indica o método ou a medida para afinar a resposta.' : 'Encontrei estas opções para o teu objetivo.')
        : entries.length ? 'Encontrei correspondências pelo nome. Consulta a ficha para confirmar a aplicação.'
          : 'Ainda não encontrei um produto que possa indicar para esse pedido. Diz-me o que queres fazer e, se souberes, a superfície, a medida ou a referência.';
      return { message, entries, evidence: result.evidence, query: lookup, terms: confirmed ? [] : terms };
    };
  }

  const api = { createReply };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CatalogueChat = api;
})(typeof globalThis === 'object' ? globalThis : this);
