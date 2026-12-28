'use strict';
const fs=require('node:fs');
const raw=process.env.BLINKER_GIO_DISCOUNT_LIMITS;
let limits={};
if(raw){
  limits=JSON.parse(raw);
  if(!limits||Array.isArray(limits)||typeof limits!=='object'||!Object.keys(limits).length||Object.entries(limits).some(([k,v])=>!/^[A-Z]$/.test(k)||!Number.isInteger(v)||v<0||v>100))throw new Error('Configuração privada dos limites GIO inválida');
}
for(const [src,dest] of [['gio.html','gio.html'],['gio-core.js','gio-core.js'],['gio.js','gio.js'],['gio.css','gio.css']])fs.copyFileSync('src/funcionalidades/'+src,'public/'+dest);
fs.writeFileSync('public/gio-config.json',JSON.stringify({limits,configured:!!raw}));
console.log('Criador GIO: tarifário existente; '+(raw?'limites comerciais configurados.':'limites comerciais não configurados.'));
