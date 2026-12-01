/* Applications and variants transcribed from the cited pages of the visual catalogues. */
(function (root) {
  'use strict';

  const paint = [
    ['0456091', 'vermelho', '3000'], ['045606', 'vermelho', '3020'],
    ['0456096', 'amarelo', '1018'], ['045603', 'amarelo', '1007'],
    ['045600', 'azul', '5015'], ['04564', 'branco', '9010'],
    ['0455301', 'branco', '9010', 'mate'], ['04553', 'branco', '9016'],
    ['0456099', 'cinzento', '7039'], ['0456092', 'cinzento', '7021'], ['045602', 'cinzento', '7042'],
    ['04561', 'preto', '', 'brilho'], ['04562', 'preto', '', 'mate'],
    ['045651', 'preto', '', 'acetinado'], ['04557', 'prata', '9006'], ['045604', 'verde', '6001'],
  ];

  const applications = [
    {
      matches: [/\b(?:limp\w*|desengordur\w*|tirar|remover|retirar|eliminar)\b/, /\b(?:trav(?:ao|oes)|frenos?)\b/],
      words: /^(?:trav(?:ao|oes)|frenos?|discos?|tambores?|pastilhas?|pecas?|auto|automovel|carro|limp\w*|desengordur\w*|sujidade|residuos?|gorduras?|oleos?|lubrificantes?)$/,
      note: 'Remove óleo, gordura e sujidade de discos e tambores de travão.',
      entries: [['04514', 76, '500ml'], ['045143', 76, '750ml'], ['045141', 76, '25l']],
    },
    {
      matches: [/\b(?:limp\w*|lav\w*|desengordur\w*|tirar|remover|retirar|eliminar)\b/, /\b(?:maos?|manos?|pele)\b/],
      words: /^(?:maos?|manos?|pele|limp\w*|lav\w*|desengordur\w*|oleos?|gorduras?|lubrificantes?|massas?|fluidas?|hidrocarbonetos?|sujidade|persistente|incrustad[ao]s?|oficina|mecanicos?)$/,
      note: 'Limpa óleos, gorduras e sujidade incrustada das mãos.',
      entries: [['04548210', 802, '4l'], ['04548110', 802], ['04548410', 803, '4l']],
    },
    {
      matches: [/\b(?:trat\w*|convert\w*|neutraliz\w*|estabiliz\w*|parar)\b/, /\b(?:ferrugem|oxidacao|oxido)\b/],
      words: /^(?:trat\w*|convert\w*|neutraliz\w*|estabiliz\w*|parar|ferrugem|oxidacao|oxido|ferro|aco|met(?:al|ais|alic[ao]s?)|enferrujad[ao]s?|oxidad[ao]s?|pecas?|chapas?|paineis|painel|portas?|estruturas?|carrocarias?)$/,
      note: 'Converte ferrugem em superfícies metálicas. A zona tratada pode ser pintada depois de seca.',
      entries: [['045890', 73, '1l']],
    },
    {
      matches: [/\b(?:solt\w*|desbloque\w*|desapert\w*|desenrosc\w*|desagarrot\w*)\b/, /\b(?:parafusos?|porcas?|roscas?|pern(?:os?|es)|fechaduras?|dobradicas?)\b/],
      words: /^(?:solt\w*|desbloque\w*|desapert\w*|desenrosc\w*|desagarrot\w*|parafusos?|porcas?|roscas?|pern(?:os?|es)|fechaduras?|dobradicas?|pres[ao]s?|gripad[ao]s?|agarrotad[ao]s?|enferrujad[ao]s?|bloquead[ao]s?|oxidad[ao]s?|ferrugem|oxidacao)$/,
      note: 'Ajuda a soltar porcas, parafusos, fechaduras e dobradiças oxidados.',
      entries: [['04521', 127, '300ml'], ['04522', 127, '5l'], ['04523', 127, '25l']],
    },
    {
      matches: [/\b(?:lubrific\w*|lubric\w*|olear)\b/, /\b(?:correntes?|cadenas?|dobradicas?)\b/],
      words: /^(?:lubrific\w*|lubric\w*|olear|correntes?|cadenas?|transmiss(?:ao|oes)|dobradicas?|spray|ruido|barulho)$/,
      note: 'Lubrificante aderente em spray, indicado para correntes de transmissão e dobradiças.',
      entries: [['04513', 133]],
    },
    {
      matches: [/\b(?:repel\w*|hidrofob\w*|prote\w*|impermeabiliz\w*)\b/, /\b(?:parabrisas?|para brisas?|vidros?|janelas?)\b/],
      words: /^(?:repel\w*|hidrofob\w*|prote\w*|impermeabiliz\w*|para|brisas?|parabrisas?|vidros?|janelas?|carro|auto|viatura|automovel|agua|chuva)$/,
      note: 'Cria uma película que repele a água no para-brisas e noutros vidros da viatura.',
      entries: [['0453181', 94, '50ml'], ['0453180', 94, '500ml']],
    },
    {
      matches: [/\b(?:ved\w*|sel\w*|fugas?)\b/, /\bescapes?\b/],
      words: /^(?:ved\w*|sel\w*|tap\w*|fugas?|tubos?|juntas?|uni(?:ao|oes)|escapes?|gases?|carro|auto|automovel)$/,
      note: 'Pasta para vedar uniões entre tubos de escape.',
      entries: [['045471', 7]],
    },
  ];

  const washAction = /\b(?:lavar|lavo|lavagem|limpar|limpeza|wash)\b/;
  const washVehicle = /\b(?:carros?|auto|automove(?:l|is)|viaturas?|veiculos?|carrocarias?|coches?)\b/;
  const washWords = /^(?:lavar|lavo|lavagem|limpar|limpeza|wash|carros?|auto|automove(?:l|is)|viaturas?|veiculos?|carrocarias?|coches?|exterior(?:es)?|pre|manual|mao|automatic[ao]s?|tune(?:l|is)|escovas?|maquinas?|espuma|espumante|seco|seca|sem|agua|champo|shampoo|champu|detergente|enxaguar|pressao)$/;
  const wash = [
    { mode: 'manual', page: 19, refs: ['0451865', '045187'], note: 'Champô para lavagem manual da carroçaria.' },
    { mode: 'pre', page: 10, refs: ['0451747'], note: 'Pré-lavagem exterior antes da lavagem manual ou automática.' },
    { mode: 'espuma', page: 17, refs: ['04518845', '04518855'], note: 'Champô para equipamentos de espuma, também aplicável manualmente.' },
    { mode: 'automatica', page: 15, refs: ['045188'], note: 'Champô para lavagem automática da carroçaria.' },
    { mode: 'automatica', also: 'espuma', slug: 'auto-geral', name: 'Auto Geral', page: 107, refs: ['0451883'],
      note: 'Champô de espuma ativa para lavagem automática, manual ou com equipamento de espuma.' },
    { mode: 'seco', page: 24, refs: ['0451764', '04517645'], note: 'Limpeza da carroçaria a seco, sem água.' },
  ];
  const washModes = {
    manual: /\b(?:manual|a mao)\b/,
    pre: /\bpre[- ]lavagem\b/,
    espuma: /\b(?:espuma|espumante|pressao)\b/,
    automatica: /\b(?:automatic[ao]s?|tune(?:l|is)|escovas?)\b/,
    seco: /\b(?:a sec[oa]|sem agua)\b/,
  };
  const reviewedOcr = new Set(['04518855', '0451764', '04517645']);

  const colours = new Map([
    ['vermelh[oa]s?|roj[oa]s?', 'vermelho'], ['pret[oa]s?|negr[oa]s?', 'preto'],
    ['branc[oa]s?|blanc[oa]s?', 'branco'], ['azu(?:l|is|les)', 'azul'], ['verdes?', 'verde'],
    ['amarel[oa]s?|amarill[oa]s?', 'amarelo'], ['cinzent[oa]s?|gris(?:es)?', 'cinzento'],
    ['prata|pratead[oa]s?|platead[oa]s?', 'prata'],
  ].map(([words, label]) => [new RegExp('^(?:' + words + ')$'), label]));

  const filler = /^(?:a|as|o|os|um|uma|uns|umas|ao|aos|de|da|do|das|dos|em|no|na|nos|nas|por|para|com|sobre|e|la|el|los|las|un|una|del|quero|preciso|pretendo|gostava|queria|qual|que|como|posso|pode|utilizar|usar|produto|produtos|material|serve|melhor|ajuda|encontrar|aplicar|aplicacao|me|podes|blink(er)?)$/;
  const paintingWords = /^(?:pint\w*|esmalte|tinta|spray|aerossol|aerosol|cor|color|metal|metais|metalic[oa]s?|ferro|aco|chapa|chapas|painel|paineis|panel|paneles|pecas?|superficies?|madeira|madera|ceramica|plasticos?|dur[oa]s?|rigid[oa]s?|interior(?:es)?|exterior(?:es)?|acabamento|mate|brilho|brilhante|acetinad[oa]s?)$/;
  const listEntries = [
    ...paint.map(([ref]) => [ref, 151, 'auto-geral']),
    ...applications.flatMap(item => item.entries.map(([ref, page]) => [ref, page, 'auto-geral'])),
    ...wash.flatMap(({ page, refs, slug = 'car-wash' }) => refs.map(ref => [ref, page, slug, reviewedOcr.has(ref)])),
  ];

  const concepts = [
    [/^(?:lavar|lavagem|lavagens|wash)$/, 'lavagem'],
    [/^(?:carros?|carrocarias?|auto|automove(?:l|is)|veiculos?|viaturas?|coches?)$/, 'veiculo'],
    [/^(?:limp\w*|clean\w*)$/, 'limpeza'],
    [/^(?:cortar|corte|cortes)$/, 'corte'],
    [/^(?:furar|furo|furos|furacao|perfur\w*)$/, 'furacao'],
    [/^(?:lixar|lixas?|lixagem)$/, 'lixagem'],
    [/^(?:polir|polimento|polimentos)$/, 'polimento'],
    [/^(?:desengordur\w*)$/, 'desengordurante'],
    [/^(?:vedar|vedantes?|vedacao|selar|selantes?|selagem)$/, 'vedacao'],
    [/^(?:lubrific\w*)$/, 'lubrificacao'],
    [/^(?:restaur\w*|restaurar|renovar|renovad\w*)$/, 'restauro'],
    [/^(?:far(?:ol|ois|os))$/, 'farol'],
    [/^(?:proteger|protecao|protetor(?:es)?|protectores?)$/, 'protecao'],
    [/^(?:inox|inoxidave(?:l|is))$/, 'inox'],
    [/^(?:metal|metais|metalic[ao]s?)$/, 'metal'],
    [/^(?:trava[oa]|travoes|frenos?)$/, 'travao'],
  ];

  function terms(normalize, value) {
    return [...new Set(normalize(value)
      .replace(/\b(\d+)\s+(ml|l|mm|kg|g)\b/g, '$1$2')
      .replace(/\bral\s*(\d{4})\b/g, 'ral$1')
      .replace(/\bpara[- ]brisas?\b/g, 'parabrisas')
      .split(/[^a-z0-9]+/)
      .filter(word => (word.length > 1 || /^\d$/.test(word)) && !filler.test(word))
      .map(word => concepts.find(([pattern]) => pattern.test(word))?.[1]
        || word.replace(/([aeiou])s$/, '$1')))];
  }

  function catalogueMatches(catalogues, requested, catalog = '') {
    if (!requested.length) return [];
    const matches = [];
    for (const [slug, name, pages] of catalogues) {
      if (catalog && slug !== catalog) continue;
      for (const [page, title, titleTerms, bodyTerms] of pages) {
        const words = ' ' + bodyTerms + ' ';
        if (!requested.every(word => words.includes(' ' + word + ' '))) continue;
        const heading = ' ' + titleTerms + ' ';
        const score = requested.filter(word => heading.includes(' ' + word + ' ')).length;
        if (requested.length === 1 && !score) continue;
        matches.push({ slug, name, page, title, score });
      }
    }
    return matches.sort((a, b) => b.score - a.score).slice(0, 8);
  }

  function createSearch(normalize, products) {
    const byReference = new Map(products.map(product => [String(product[0]), product]));
    let index;
    return function search(input, accept) {
      const text = normalize(input).replace(/(\d+)\s+(ml|l)\b/g, '$1$2')
        .replace(/\bpara\s+brisas\b/g, 'parabrisas');
      const words = text.split(/[^a-z0-9]+/).filter(Boolean);
      const relevant = words.filter(word => !filler.test(word));
      const evidence = new Map();
      const results = [];
      function add([ref, page], note, slug = 'auto-geral', name = 'Auto Geral') {
        const product = byReference.get(ref);
        if (!product || evidence.has(ref) || (accept && !accept(product))) return;
        results.push(product);
        evidence.set(ref, { page, note, slug, name });
      }

      const unsupported = [];
      const ral = [...text.matchAll(/\bral\s*(\d{4})\b/g)].map(match => match[1]);
      if (/\b(?:pintar|pinte|pinturas?|tintas?|esmalte|ral(?:\d{4})?)\b/.test(text)) {
        const colourOf = word => [...colours].find(([pattern]) => pattern.test(word))?.[1];
        const requestedColours = relevant.map(colourOf).filter(Boolean);
        const finishOf = word => ({ mate: 'mate', brilho: 'brilho', brilhante: 'brilho', acetinado: 'acetinado', acetinada: 'acetinado' })[word];
        const finishes = relevant.map(finishOf).filter(Boolean);
        const attributes = new Set(ral.flatMap(code => ['ral', code, 'ral' + code]));
        const unmet = relevant.filter(word => !paintingWords.test(word) && !colourOf(word) && !attributes.has(word));
        if (/\bplastico[s]?\b/.test(text) && !/\b(?:duro[s]?|rigido[s]?)\b/.test(text)) {
          unmet.push('tipo de plástico');
        }
        if (unmet.length) return answer([...new Set(unmet)]);
        for (const [ref, colour, code, finish] of paint) {
          if (requestedColours.length && !requestedColours.includes(colour)) continue;
          if (ral.length && !ral.includes(code)) continue;
          if (finishes.length && !finishes.includes(finish)) continue;
          add([ref, 151], 'Tinta em spray para metais, madeira, cerâmica e plástico duro.'
            + (code ? ' RAL ' + code + '.' : ''));
        }
      } else if (washAction.test(text) && washVehicle.test(text) && relevant.every(word => washWords.test(word))
        && (!words.includes('sem') || /\bsem agua\b/.test(text))) {
        const modes = Object.entries(washModes).filter(([, pattern]) => pattern.test(text)).map(([mode]) => mode);
        const explicit = modes.length > 1 ? modes.filter(mode => mode !== 'manual') : modes;
        if (explicit.length > 1) return answer(['método de lavagem']);
        const shampoo = /\b(?:champo|shampoo|champu)\b/.test(text);
        const withWater = /\bcom agua\b/.test(text);
        for (const { mode, also, page, refs, note, slug = 'car-wash', name = 'Car Wash' } of wash) {
          if (explicit.length && !explicit.includes(mode) && !explicit.includes(also)) continue;
          if ((shampoo && ['pre', 'seco'].includes(mode)) || (withWater && mode === 'seco')) continue;
          for (const ref of refs) add([ref, page], note, slug, name);
        }
      } else {
        const volumes = relevant.filter(word => /^\d+(?:ml|l)$/.test(word));
        for (const item of applications) {
          if (!item.matches.every(pattern => pattern.test(text))) continue;
          const unmet = relevant.filter(word => !item.words.test(word) && !volumes.includes(word));
          if (unmet.length) {
            unsupported.push(...unmet);
            continue;
          }
          for (const entry of item.entries) {
            if (!volumes.length || volumes.includes(entry[2])) add(entry, item.note);
          }
        }
      }
      return answer(results.length ? [] : [...new Set(unsupported)]);

      function answer(unverified) {
        const requested = results.length ? [] : terms(normalize, input);
        if (!results.length && requested.length) {
          index ??= products.map(product => [product, new Set([String(product[0]), ...terms(normalize, product[1])])]);
          for (const [product, keywords] of index) {
            if (requested.every(word => keywords.has(word)) && (!accept || accept(product))) results.push(product);
          }
        }
        return { results, evidence, unverified, requested, ignored: [], corrected: [] };
      }
    };
  }

  const api = { createSearch, listEntries, terms, catalogueMatches };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ObjectiveSearch = api;
})(globalThis);
