'use strict';
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync('public/'+f,'utf8');
const ctx=vm.createContext({});ctx.window=ctx;
for(const file of ['products.js','families.js','catalog-meta.js','tema/catalogue-data.js'])vm.runInContext(read(file),ctx,{filename:file});
let html=read('index.html');
for(const match of html.matchAll(/<script[^>]+src="(tema\/runtime-\d+\.js)(?:\?[^"]*)?"/g))for(const extra of read(match[1]).matchAll(/for\(const p of (\[\[.*?\]\])\)\{if\(!PRODUCTS\.some/g)){ctx.rows=JSON.parse(extra[1]);vm.runInContext('for (const row of rows) if (!PRODUCTS.some(p => p[0] === row[0])) PRODUCTS.push(row)',ctx)}
vm.runInContext(read('pesquisa/data.js'),ctx);
const {products,quick}=vm.runInContext('({products:PRODUCTS,quick:QUICK_DATA})',ctx);
const legacy=read('equivalences.js');
const match=legacy.match(/const EQUIVALENCES = (\[.*\]);/);
assert(match,'Registos de equivalência em falta');
const records=[...JSON.parse(match[1]),...require('../../dados/referencias/equivalencias-adicionais.cjs')],refs=new Set(products.map(r=>String(r[0])));
assert(products.length>=20000&&records.length>=57,'Índice de comparação incompleto');
assert(records.every(r=>refs.has(r.blinkerCode)&&r.code&&r.brand&&Array.isArray(r.sources)&&Array.isArray(r.evidence)),'Registo de comparação inválido');
assert(new Set(records.map(r=>r.brand+'|'+r.code.toLowerCase().replace(/[^a-z0-9]/g,'')+'|'+r.blinkerCode)).size===records.length,'Comparação duplicada');
const data={products:products.map(r=>[String(r[0]),r[1]]),records,sources:quick.catalogueSources};
fs.writeFileSync('public/equivalencias-data.json',JSON.stringify(data));
for(const file of ['equivalencias.html','equivalence-core.js','equivalencias.js','equivalencias.css'])fs.copyFileSync('src/funcionalidades/'+file,'public/'+file);
// Preserve both existing directions and previously shared deep links. The new page replaces the old UI.
let modern=legacy.replace("eqNav.onclick = () => show('equiv');","eqNav.onclick = () => { location.href='/equivalencias.html'; };")
 .replace(/function openEquivalences\(ref\) \{\n[^\n]*\n\}/,"function openEquivalences(ref) { location.href='/equivalencias.html?blinker='+encodeURIComponent(ref); }")
 .replace("if (location.hash === '#concorrencia') { show('equiv'); setDirection(true); return; }","if (location.hash === '#concorrencia') { location.replace('/equivalencias.html'); return; }")
 .replace("if (ref && eqRefs.has(ref)) openEquivalences(ref);","if (ref && eqRefs.has(ref)) location.replace('/equivalencias.html?blinker='+encodeURIComponent(ref));");
assert(modern!==legacy&&modern.includes("location.href='/equivalencias.html?blinker='")&&modern.includes("location.replace('/equivalencias.html')"),'Integração da pesquisa de concorrência em falta');
fs.writeFileSync('public/equivalences.js',modern);
const hash=crypto.createHash('sha256').update(modern).digest('hex').slice(0,12);
html=html.replace(/equivalences\.js\?v=[a-f0-9]+/,'equivalences.js?v='+hash);fs.writeFileSync('public/index.html',html);
console.log('Equivalências: '+records.length+' comparações documentadas, '+products.length+' referências Blinker; '+records.filter(r=>r.classification==='alternative').length+' alternativas, '+records.filter(r=>r.classification==='pending').length+' por verificar.');
