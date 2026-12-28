(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.BlinkerGio=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const normalize=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const integer=(s,min,max)=>/^\d+$/.test(String(s))&&Number.isSafeInteger(Number(s))&&Number(s)>=min&&Number(s)<=max?Number(s):null;
function ticks(s){
 const m=/^(\d+)(?:[,.](\d{1,4}))?$/.exec(String(s??'').trim());
 if(!m)return null;const v=Number(m[1])*10000+Number((m[2]||'').padEnd(4,'0'));
 return Number.isSafeInteger(v)&&v>0?v:null;
}
function targetCents(s){
 const m=/^(\d+)(?:[,.](\d{1,2}))?$/.exec(String(s??'').trim());if(!m)return null;
 const n=Number(m[1])*100+Number((m[2]||'').padEnd(2,'0'));return Number.isSafeInteger(n)&&n>0?n:null;
}
function packs(p){return [...new Set(String(p??'').split('/').map(x=>integer(x.trim(),1,100000)).filter(x=>x!==null))].sort((a,b)=>a-b)}
function qtyValid(q,p){const a=packs(p);return a.length>0&&a.some(n=>q%n===0)}
function amount(t,q,d){
 if(!Number.isSafeInteger(t)||!Number.isSafeInteger(q)||!Number.isInteger(d)||d<0||d>100)return null;
 const v=BigInt(t)*BigInt(q)*BigInt(100-d);
 // PVP is stored in 1/10000 EUR; round the final line to a cent, half up.
 const cents=(v+5000n)/10000n;
 return cents<=BigInt(Number.MAX_SAFE_INTEGER)?Number(cents):null;
}
function evaluate(line,row,limits){
 const q=integer(line.qty,1,100000),d=line.gift?100:integer(line.discount,0,100),t=ticks(row?.[2]),max=Object.hasOwn(limits||{},row?.[3])?limits[row[3]]:null;
 if(q===null||d===null||t===null||!qtyValid(q,row?.[4]))return {valid:false,reason:'Confirma PVP, quantidade e desconto inteiro, respeitando a embalagem.'};
 const gross=amount(t,q,0),net=amount(t,q,d);
 if(gross===null||net===null)return {valid:false,reason:'Valor demasiado elevado.'};
 return {valid:true,q,d,gross,net,max,exception:line.gift||max===null||d>max,reason:line.gift?'Oferta a 100%: validar GIO.':max===null?'Limite não configurado.':d>max?'Acima do limite: validar GIO.':''};
}
function calculate(lines,byRef,limits){
 let gross=0,net=0,gifts=0,exceptions=0,valid=lines.length>0;
 const results=lines.map(l=>{const r=evaluate(l,byRef.get(l.ref),limits);if(!r.valid){valid=false;return r}gross+=r.gross;net+=r.net;if(l.gift)gifts+=r.gross;if(r.exception)exceptions++;return r});
 if(![gross,net,gifts].every(Number.isSafeInteger))valid=false;
 return {valid,gross,net,gifts,exceptions,results};
}
function findProducts(rows,query,limit=20){
 const q=normalize(query);if(q.length<2)return [];
 const words=q.split(/\s+/);return rows.map(r=>{const ref=normalize(r[0]),name=normalize(r[1]);const score=ref===q?0:ref.startsWith(q)?1:words.every(w=>name.includes(w)||ref.includes(w))?2:99;return {r,score}}).filter(x=>x.score<99).sort((a,b)=>a.score-b.score).slice(0,limit).map(x=>x.r);
}
function suggest(lines,byRef,limits,target){
 if(!Number.isSafeInteger(target)||target<1)return null;
 const result=calculate(lines,byRef,limits);if(!result.valid)return null;
 // Fixed gifts and locked lines; only normal lines within known official limits may change.
 let fixed=0;const work=[];
 lines.forEach((l,i)=>{const r=result.results[i];if(l.gift||l.locked||r.max===null){fixed+=r.net;return}const t=ticks(byRef.get(l.ref)[2]);work.push({i,options:Array.from({length:Math.min(100,r.max)+1},(_,d)=>({d,net:amount(t,r.q,d)}))})});
 if(!work.length)return {discounts:lines.map(l=>l.gift?100:Number(l.discount)),net:result.net,exact:result.net===target,adjustable:0};
 // Bounded beam: rank intermediate totals against the feasible interval of the remaining lines.
 const lo=Array(work.length+1).fill(0),hi=lo.slice();
 for(let i=work.length-1;i>=0;i--){const o=work[i].options;lo[i]=lo[i+1]+o[o.length-1].net;hi[i]=hi[i+1]+o[0].net}
 let states=[{net:fixed,ds:[],change:0}];
 for(let i=0;i<work.length;i++){const seen=new Map(),orig=Number(lines[work[i].i].discount);
  for(const s of states)for(const o of work[i].options){const net=s.net+o.net,change=s.change+Math.abs(o.d-orig),old=seen.get(net);if(!old||change<old.change)seen.set(net,{net,change,ds:[...s.ds,o.d]})}
  const dist=s=>Math.max(0,target-(s.net+hi[i+1]),s.net+lo[i+1]-target);
  const mid=s=>Math.abs(target-(s.net+(lo[i+1]+hi[i+1])/2));
  states=[...seen.values()].sort((a,b)=>dist(a)-dist(b)||mid(a)-mid(b)||a.change-b.change).slice(0,600);
 }
 const best=states.sort((a,b)=>Math.abs(a.net-target)-Math.abs(b.net-target)||a.change-b.change)[0],discounts=lines.map(l=>l.gift?100:Number(l.discount));
 work.forEach((w,i)=>{discounts[w.i]=best.ds[i]});return {discounts,net:best.net,exact:best.net===target,adjustable:work.length};
}
return {ticks,targetCents,packs,qtyValid,amount,evaluate,calculate,findProducts,suggest};
});
