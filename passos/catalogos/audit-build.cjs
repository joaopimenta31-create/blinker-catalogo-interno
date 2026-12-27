'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const {audit} = require('../../src/funcionalidades/catalogue-audit.cjs');
const read = f => fs.readFileSync('public/'+f,'utf8');
const ctx = vm.createContext({}); ctx.window=ctx;
for (const file of ['products.js','families.js','catalog-meta.js','tema/catalogue-data.js']) vm.runInContext(read(file),ctx,{filename:file});
// The theme extracts the legacy inline additions into runtime scripts. Read only their
// literal product rows, not their browser/DOM code, in the same order as the page.
for (const match of read('index.html').matchAll(/<script[^>]+src="(tema\/runtime-\d+\.js)(?:\?[^"]*)?"/g)) {
  for (const extra of read(match[1]).matchAll(/for\(const p of (\[\[.*?\]\])\)\{if\(!PRODUCTS\.some/g)) {
    ctx.rows = JSON.parse(extra[1]);
    vm.runInContext('for (const row of rows) if (!PRODUCTS.some(p => p[0] === row[0])) PRODUCTS.push(row)',ctx);
  }
}
vm.runInContext(read('pesquisa/data.js'),ctx,{filename:'pesquisa/data.js'});
const {products,quick}=vm.runInContext('({products:PRODUCTS,quick:QUICK_DATA})',ctx);
if (products.length < 20000) throw new Error('Índice de pesquisa incompleto');
const catalogues = {};
for (const [slug] of quick.catalogueSources.names) {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error('Nome de catálogo inválido');
  const file='catalogs/'+slug+'/index.json';
  if (!fs.existsSync('public/'+file)) continue;
  const meta=JSON.parse(read(file));
  if (!Number.isInteger(meta.page_count)||meta.page_count<1) throw new Error('Número de páginas inválido: '+slug);
  catalogues[slug]={page_count:meta.page_count};
}
const report = audit({products,quick,catalogues,tariff:JSON.parse(read('data/prices-2026-11-11.json')),coverage:JSON.parse(read('coverage-data.json')),date:new Date().toISOString()});
fs.writeFileSync('public/auditoria-data.json',JSON.stringify(report));
fs.copyFileSync('src/funcionalidades/audit.html','public/auditoria.html');
console.log('Auditoria automática: '+JSON.stringify(report.totals)+'; '+JSON.stringify(report.counts));
