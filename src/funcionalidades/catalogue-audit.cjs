'use strict';

const categories = {
  duplicate: ['Referência duplicada no índice', 'erro'],
  tariffDuplicate: ['Referência duplicada na tarifa', 'erro'],
  missingIndex: ['Referência da tarifa ausente da pesquisa', 'erro'],
  description: ['Descrição em falta', 'revisao'],
  noPrice: ['Sem PVP positivo no índice', 'revisao'],
  priceMismatch: ['PVP diferente da tarifa', 'revisao'],
  packaging: ['Embalagem diferente da tarifa', 'revisao'],
  noTariff: ['Sem correspondência na tarifa', 'revisao'],
  family: ['Família de 3 dígitos sem designação', 'revisao'],
  noSource: ['Sem ligação de catálogo no índice', 'revisao'],
  invalidSource: ['Ligação de catálogo inválida', 'erro'],
  unknownSource: ['Catálogo indisponível nesta compilação', 'revisao'],
  missingMedia: ['Sem imagem validada na cobertura', 'revisao'],
};

function audit({ products, tariff, quick, catalogues, coverage = [], date }) {
  if (!Array.isArray(products) || !products.length || !Array.isArray(tariff.rows) || !tariff.rows.length ||
      !Array.isArray(quick.catalogueSources?.names) || !quick.catalogueSources?.refs) throw new Error('Dados da auditoria indisponíveis');
  const issues = [], counts = Object.fromEntries(Object.keys(categories).map(key => [key, 0]));
  const indexed = new Map(), priced = new Map(), media = new Map(coverage.map(r => [r[0],r[2]]));
  const names = quick.catalogueSources.names, refs = quick.catalogueSources.refs;
  const families = quick.referenceFamilyNames || {};
  const add = (code, ref, description, detail) => {
    counts[code]++;
    issues.push([code, ref, description || '', detail]);
  };
  const decimal = value => value == null || value === '' ? NaN : Number(String(value).replace(',', '.'));
  for (const row of products) {
    if (!Array.isArray(row) || typeof row[0] !== 'string' || !row[0].trim()) throw new Error('Referência inválida no índice');
    const [ref, name] = row;
    if (indexed.has(ref)) add('duplicate', ref, name, 'Mais de um registo no índice de pesquisa.');
    else indexed.set(ref, row);
  }
  for (const row of tariff.rows) {
    const [ref, name] = row;
    if (priced.has(ref)) add('tariffDuplicate', ref, name, 'Mais de um registo na tarifa de origem.');
    else priced.set(ref, row);
  }
  for (const [ref, row] of priced) {
    if (!indexed.has(ref)) add('missingIndex', ref, row[1], 'Consta da tarifa mas não do índice principal.');
  }
  const normalizedPack = value => String(value ?? '').replace(/\s/g, '').split('/').sort().join('/');
  for (const [ref,[, name, price,,pack]] of indexed) {
    if (!name?.trim() || name.trim().toUpperCase() === ref.toUpperCase()) add('description',ref,name,'Sem designação útil no índice.');
    const value = decimal(price);
    if (!Number.isFinite(value) || value <= 0) add('noPrice',ref,name,'PVP não indicado ou não positivo; confirmar disponibilidade.');
    const source = priced.get(ref);
    if (!source) add('noTariff',ref,name,'Pode ser um artigo de catálogo especial ou promoção.');
    else {
      const expected = decimal(source[2]);
      if (value > 0 && expected > 0 && Math.abs(value-expected)>0.00005) add('priceMismatch',ref,name,'Índice: '+price+' €; tarifa: '+source[2]+' €. Confirmar eventuais exceções.');
      if (normalizedPack(pack) !== normalizedPack(source[4])) add('packaging',ref,name,'Índice: '+(pack||'—')+'; tarifa: '+(source[4]||'—')+'.');
    }
    const prefix = ref.slice(0,3);
    if (/^\d{3}$/.test(prefix) && !families[prefix]?.[0]) add('family',ref,name,'Família '+prefix+' sem designação no índice de famílias.');
    const links = refs[ref] || [];
    if (!links.length) add('noSource',ref,name,'Sem página de catálogo associada no índice de pesquisa; pode existir outra fonte.');
    for (const [id,page] of links) {
      const entry = names[id], meta = entry && catalogues[entry[0]];
      if (!entry || !Number.isInteger(page) || page < 1 || (meta && page > meta.page_count)) {
        add('invalidSource',ref,name,(entry?.[1] || 'Catálogo desconhecido')+' · página '+page+'.');
      } else if (!meta) add('unknownSource',ref,name,entry[1]+' · página '+page+'; não foi possível validar.');
    }
    if (media.get(ref)==='missing') add('missingMedia',ref,name,'O relatório de cobertura não encontrou foto individual nem página de apresentação.');
  }
  const affected = new Set(issues.map(r => r[1]));
  return {version:1,date,tariffDate:tariff.date, totals:{products:indexed.size,tariff:priced.size,catalogues:Object.keys(catalogues).length,issues:issues.length,affected:affected.size,errors:issues.filter(r=>categories[r[0]][1]==='erro').length,mediaChecked:[...indexed.keys()].filter(ref=>media.has(ref)).length},categories,counts,issues};
}
module.exports = {audit};
