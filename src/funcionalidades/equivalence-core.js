(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.BlinkerEquivalence=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const normalize=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const compact=s=>normalize(s).replace(/[\s.\-_/]/g,'');
const aliases={wurth:'Würth',wuerth:'Würth',berner:'Berner',forch:'Förch',foerch:'Förch',loctite:'Loctite','3m':'3M',crc:'CRC',motip:'Motip',soudal:'Soudal','liqui moly':'Liqui Moly',facom:'Facom',wera:'Wera',hazet:'Hazet'};
function brandOf(s){return aliases[normalize(s)]||''}
function separateBrand(value){const text=String(value??'').trim();const match=/^(W[üu]rth|Wuerth|Berner|F[öo]rch|Foerch|Loctite|3M|CRC|Motip|Soudal|Liqui Moly|Facom|Wera|Hazet)\b\s*[:–-]?\s*/i.exec(text);return {brand:match?brandOf(match[1]):'',text:match?text.slice(match[0].length).trim():text}}
function codeLike(s){const c=compact(s);return /\d/.test(c)&&/^[a-z0-9]+$/.test(c)&&(!/[a-z]{3,}/.test(c)||/^\d/.test(c))}
function reviewed(records,query,brand='',direction='reverse'){
 const {brand:embedded,text}=separateBrand(query),b=brand||embedded,key=compact(text);if(!key||(brand&&embedded&&brand!==embedded))return [];
 return records.filter(r=>!b||r.brand===b).filter(r=>direction==='forward'?compact(r.blinkerCode)===key:compact(r.code)===key);
}
function classify(r){return r.fullEquivalence===true&&r.classification==='confirmed'&&r.sources?.length&&r.evidence?.length?'Equivalência confirmada':r.classification==='alternative'?'Alternativa documentada':'Correspondência por verificar'}
function createSearch(engine,products){
 const index=engine.createIndex(products,{products:{}},{});
 const byRef=new Map(products.map(p=>[String(p[0]),p]));
 return function search(text,options={}){
  const q=String(text??'').trim();if(q.length<2)return [];
  const query=engine.prepareQuery(q);if(query.empty||!query.units.length)return [];
  if(query.code)return options.allowCode&&byRef.has(query.compact)?[byRef.get(query.compact)]:[];
  // Keep the full set of meaningful search terms. Reject fuzzy or partial words.
  for(const u of query.units){u.variants=(u.variants||[]).filter(v=>v.kind!=='fuzzy');delete u.prefix}
  return index.map(e=>({p:e.p,rank:engine.rank({...e,ref:''},query)})).filter(e=>e.rank>0).sort((a,b)=>b.rank-a.rank).slice(0,30).map(e=>e.p);
 };
}
function officialLinks(brand,term){const routes={'Würth':'https://eshop.wurth.pt/is-bin/INTERSHOP.enfinity/WFS/3124-B1-Site/pt_PT/-/EUR/ViewAfterSearch-ExecuteAfterSearch?VisibleSearchTerm=','Berner':'https://shop.berner.eu/pt-pt/search?text=','Förch':'https://www.forch.pt/search/'};const other={'Loctite':'https://www.henkel-adhesives.com/','3M':'https://www.3m.com.pt/','CRC':'https://www.crcind.com/','Motip':'https://www.motip.com/','Soudal':'https://www.soudal.com/','Liqui Moly':'https://www.liqui-moly.com/','Facom':'https://www.facom.com/','Wera':'https://www.wera.de/','Hazet':'https://www.hazet.de/'};if(brand&&other[brand])return [{label:brand+' · site oficial',url:other[brand]}];return Object.keys(routes).filter(b=>!brand||brand===b).map(b=>({label:b+' · procurar no catálogo oficial',url:routes[b]+encodeURIComponent(String(term??'').trim())}))}
function safeOfficialUrl(value){try{const u=new URL(value);return u.protocol==='https:'?u.href:null}catch{return null}}
return {brandOf,separateBrand,compact,codeLike,reviewed,classify,createSearch,officialLinks,safeOfficialUrl};
});
