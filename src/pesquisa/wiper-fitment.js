/* Vehicle applications are read at the private build from the printed catalogue.
   The public layout contains only token positions and page fingerprints. */
(function(root,factory){
  if(typeof module==='object'&&module.exports) module.exports=factory();
  else root.BlinkerWiperFitment=factory();
})(typeof globalThis==='undefined'?this:globalThis,function(){
  'use strict';
  const POSITIONS=['driver','passenger','rear'];
  const EARLIEST=1965, LATEST=2011;
  function date(value){
    const text=String(value||'').trim();
    const m=/^(?:(0[1-9]|1[0-2])[./])?(\d{2}|\d{4})$/.exec(text);
    if(!m)return null;
    const raw=Number(m[2]),year=m[2].length===4?raw:raw>=50?1900+raw:2000+raw;
    if(year<EARLIEST||year>LATEST)return null;
    return {year,month:m[1]?Number(m[1]):null};
  }
  function size(raw){
    return /^\d{2}$/.test(raw)&&Number(raw)>=20&&Number(raw)<=100?Number(raw):null;
  }
  function tokens(text){return String(text||'').normalize('NFC').trim().split(/\s+/);}
  function buildIndex(catalogues,tariff,layout){
    const crypto=require('node:crypto');
    layout=layout||require('./wiper-layout.json');
    const vehicle=catalogues.find(c=>c.slug==='limpa-para-brisas');
    const auto=catalogues.find(c=>c.slug==='auto-geral');
    const verified=new Map();
    for(const page of vehicle?.pages||[]){
      if(!layout.pages[page.page])continue;
      const t=tokens(page.text);
      if(crypto.createHash('sha256').update(t.join(' ')).digest('hex')===layout.pages[page.page])
        verified.set(page.page,t);
    }
    const value=(p,indices)=>(Array.isArray(indices)?indices:[indices]).map(i=>verified.get(p)?.[i]||'').join(' ').trim();
    const rows=[];
    for(const [page,[brandPage,brandPos],columns,origin] of layout.rows){
      if(!verified.has(page)||!verified.has(brandPage))continue;
      const brand=value(brandPage,brandPos);
      const [model,from,to,...measurements]=columns.map(pos=>value(page,pos));
      if(!brand||!model||!['','-'].includes(from)&&!date(from)||!['','-','+'].includes(to)&&!date(to))continue;
      if(!measurements.some(x=>size(x)!==null)||measurements.some(x=>!['','-'].includes(x)&&size(x)===null))continue;
      rows.push({brand,model,from,to,driver:size(measurements[0]),passenger:size(measurements[1]),rear:size(measurements[2]),rearPrinted:measurements[2],origin,page});
    }
    const options=[];
    for(const page of auto?.pages||[]){
      const title=String(page.text||'').split('\n').slice(0,4).join(' ').replace(/\s+/g,' ');
      const line=/ESCOVAS LIMPA PARA BRISAS FLEX(?:\s|$)/i.test(title)?['AeroFlex','front']:
        /ESCOVA LIMPA PARA-BRISAS FLEXIVEL AEROTECH/i.test(title)?['AeroTech','front']:
        /ESCOVAS LIMPA PARA-BRISAS TRASEIRAS/i.test(title)?['Traseira flexível','rear']:null;
      if(!line)continue;
      const after=String(page.text).split(/REF\.\s*COMPRIMENTO\s*\(CM\)/i)[1];
      if(!after)continue;
      // Only a printed reference followed by its printed length, in the identified table.
      for(const m of after.matchAll(/^\s*(\d{6,10})[ \t]*\r?\n[ \t]*(\d{2})[ \t]*$/gm)){
        const ref=m[1],length=size(m[2]);
        if(length===null||!tariff.has(ref)||!page.references?.includes(ref))continue;
        if(!options.some(o=>o.ref===ref))options.push({ref,length,line:line[0],position:line[1],page:page.page});
      }
    }
    return {rows,options,earliest:EARLIEST,latest:LATEST,verifiedPages:verified.size};
  }
  // A missing final year (including the printed "+" or dash) is an open interval.
  const openEnd=value=>['','-','+'].includes(String(value??'').trim());
  function covers(row,year,month){
    if(year==='all')return true;
    const y=Number(year);
    if(!Number.isInteger(y)||y<EARLIEST)return false;
    const start=date(row.from),end=date(row.to);
    if(!start&&!end)return false;
    // A missing start does not establish an earlier application.
    if(!start&&y!==end?.year)return false;
    if(!end&&!openEnd(row.to))return false;
    const m=Number(month)||0;
    if(start&&(y<start.year||y===start.year&&m&&start.month&&m<start.month))return false;
    if(end&&(y>end.year||y===end.year&&m&&end.month&&m>end.month))return false;
    return true;
  }
  function formatDate(v){
    const d=date(v);
    if(!d)return '';
    return d.month?String(d.month).padStart(2,'0')+'/'+d.year:String(d.year);
  }
  function period(row){
    return (formatDate(row.from)||'Início não indicado')+' – '+(openEnd(row.to)&&date(row.from)?'em vigor (sem data de fim)':formatDate(row.to)||'fim não indicado');
  }
  function createFinder(data){
    const rows=Array.isArray(data?.rows)?data.rows:[],options=Array.isArray(data?.options)?data.options:[];
    const latest=data?.latest||LATEST,earliest=data?.earliest||EARLIEST;
    const unique=arr=>[...new Set(arr)].sort((a,b)=>a.localeCompare(b,'pt',{numeric:true,sensitivity:'base'}));
    return {
      available:rows.length>0,earliest,latest,
      brands:unique(rows.map(r=>r.brand)),
      models(brand){return unique(rows.filter(r=>r.brand===brand).map(r=>r.model));},
      matches(brand,model,year,month){return rows.filter(r=>r.brand===brand&&r.model===model&&covers(r,year,month));},
      options(position,length){return POSITIONS.includes(position)&&Number.isInteger(length)?options.filter(o=>o.length===length&&o.position===(position==='rear'?'rear':'front')):[];},
      lengths(position){return [...new Set(options.filter(o=>o.position===(position==='rear'?'rear':'front')).map(o=>o.length))].sort((a,b)=>a-b);},
      period
    };
  }
  return {buildIndex,createFinder,covers,period,date};
});
