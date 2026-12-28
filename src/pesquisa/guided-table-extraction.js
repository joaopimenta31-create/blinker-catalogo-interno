/* Conservative, catalogue-only parsers. Table cells are read in the order printed
   by the digital PDF; missing/merged columns are never guessed from the SKU. */
'use strict';
const clean=value=>String(value??'').normalize('NFC').replace(/\u00a0/g,' ').trim();
const folded=value=>clean(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
const code=/^\d{5,10}(?:-\d{2,3})?$/;
const decimal='\\d{1,4}(?:[.,]\\d{1,4})?';
const dimensions=new RegExp('^(?:[<>≤≥]\\s*)?[+−-]?'+decimal+'(?:\\s*(?:[x×/±–-]|a)\\s*[+−-]?'+decimal+')*$','iu');
const metric=/^M\s*[-–]?\s*(\d{1,3}(?:[.,]\d+)?)(?:\s*[x×]\s*\d+(?:[.,]\d+)?)?$/i;
const missing=/^[-–—]+$/;
const finitePositive=s=>/^\d{1,4}(?:[.,]\d+)?$/.test(s)?Number(s.replace(',','.')):NaN;
const formatted=s=>clean(s).replace(/(\d)\.(?=\d)/g,'$1,').replace(/\s*[x×]\s*/gi,' × ').replace(/(\d)\s*[-–]\s*(?=\d)/g,'$1–').replace(/\s+/g,' ');
const fmtUnit=(s,u)=>formatted(s)+(u?' '+({v:'V',w:'W',a:'A',l:'L',k:'K',nm:'Nm','°c':'°C'}[u]||u):'');
const fullCode=(line,known)=>{
  const s=clean(line).replace(/^(?:REF(?:ERÊNCIAS?)?\.?|C[ÓO]D(?:IGO)?\.?)\s*:?\s*/iu,'');
  if(code.test(s)&&known.has(s))return s;
  // Blinker prints some full codes as a three-digit family plus a spaced suffix.
  // The entirety of the cell must be a printed reference, confirmed in the product base.
  if(/^\d{3} \d{2,7}$/.test(s)&&known.has(s.replace(' ','')))return s.replace(' ','');
  return null;
};
const unitPattern='mm²|mm2|cm²|cm2|mm|cm|m|ml|l|kg|g|bar|v|w|a|k|lm|nm|°c|°|rpm|%';
const symbolic=/^(?:[A-Za-z][A-Za-z0-9]{0,2}|[Øø⌀])$/u;
const headerFields={
  'ø':'diameter','⌀':'diameter','diametro':'diameter','diametro nominal':'diameter','ø nominal':'diameter',
  'diametro interior':'inner','ø interior':'inner','diametro exterior':'outer','ø exterior':'outer',
  'medida':'measure','medidas':'measure','dimensoes':'measure','comprimento':'length','comprim.':'length','largura':'width','altura':'height','espessura':'thickness',
  'passo':'pitch','paso':'pitch','passo rosca':'pitch','passo de rosca':'pitch','rosca':'thread','metrica':'thread',
  'cor':'colour','material':'material','acabamento':'finish','classe':'grade','qualidade':'grade',
  'tensao':'voltage','voltagem':'voltage','potencia':'power','corrente':'current','capacidade':'capacity','conteudo':'capacity','volume':'capacity',
  'peso':'weight','pressao':'pressure','pressao maxima':'pressure','pressao de trabalho':'pressure','temperatura':'temperature','fluxo luminoso':'luminousFlux',
  'temperatura de cor':'colourTemp','casquilho':'base','tipo de lampada':'lamp','tamanho':'size','granulometria':'grain','grao':'grain',
  'comprimento da mangueira':'hose','comprimento da bobine':'bobine','longitude bobine':'bobine','metro de mangueira':'hose',
  'angulo':'angle','binario':'torque','diametro do orificio':'holeDiameter','diametro orificio':'holeDiameter','ø orificio':'holeDiameter',
  'carga maxima':'maxLoad','chave':'keySize','medida chave':'keySize','seccao':'crossSection','seccao do cabo':'crossSection','nº polos':'poles','numero de polos':'poles',
  's (chave)':'keySize','a (llave)':'keySize','s (llave)':'keySize','nº dentes':'teeth','numero de dentes':'teeth','rpm':'speed','velocidade':'speed','velocidade maxima':'speed',
  'largura do anel':'width','largura da banda':'width','largura da cinta':'width',
};
const textual=new Set(['colour','material','finish','grade','thread','base','lamp','size']);
const refHeader=s=>{
  const p=folded(s);const m=/^ref(?:erencias?)?\.?\s*(.*)$/.exec(p);if(!m)return null;
  const suffix=m[1].trim();if(!suffix)return {kind:'ref',facts:[]};
  const f=/^(a2|a4|inox(?: a[24])?|zn|zincad[oa]|pv|pavonad[oa]|bicromad[oa]|galvanizad[oa]|azulad[oa]|fosfatad[oa]|sem banho)(?:\s+(\d{1,2}[.,]\d))?$/.exec(suffix);
  if(!f)return null;
  const finish={a2:'A2',a4:'A4',zn:'ZN',zincado:'Zincado',zincada:'Zincado',pv:'PV',pavonado:'Pavonado',pavonada:'Pavonado',inox:'Inox','inox a2':'Inox A2','inox a4':'Inox A4',bicromado:'Bicromado',bicromada:'Bicromado',galvanizado:'Galvanizado',galvanizada:'Galvanizado',azulado:'Azulado',azulada:'Azulado',fosfatado:'Fosfatado',fosfatada:'Fosfatado','sem banho':'Sem banho'}[f[1]];
  // Preserve the column marking; PV/ZN are catalogue abbreviations, A2/A4 are printed classes.
  return {kind:'ref',facts:[['finish',finish],...(f[2]?[['grade',formatted(f[2])]]:[])]};
};
function column(raw){
  const s=clean(raw).replace(/\s+/g,' '),ref=refHeader(s);if(ref)return ref;
  const p=folded(s).replace(/ºc/g,'°c'),m=new RegExp('^(.*?)\\s*(?:\\(('+unitPattern+')\\)|\\s+('+unitPattern+'))$','i').exec(p);
  let label=m?m[1].trim():p,unit=m?(m[2]||m[3]).toLowerCase():'';
  // Some tables explicitly print L (mm), while the drawing supplies other letter labels.
  let field=Object.hasOwn(headerFields,label)?headerFields[label]:null;
  if(!field&&label==='l'&&unit)field='length';
  if(!field&&unit&&symbolic.test(label)){
    const printed=s.match(/^[^\s(]+/)?.[0];
    if(printed)field='column:'+printed+' ('+unit+')';
  }
  // Never infer an unlabelled physical dimension; explicit symbols with no unit
  // other than the diameter sign are not enough to identify a field.
  if(!field)return null;
  const kind=textual.has(field)?'text':'numeric';
  return {kind,field,unit,label};
}
function headers(lines,start){
  const cols=[];let end=start;
  while(end<Math.min(lines.length,start+25)&&cols.length<12){
    let found=null,n=0;
    for(let k=3;k>=1;k--){if(end+k>lines.length)continue;const c=column(lines.slice(end,end+k).join(' '));if(c){found=c;n=k;break;}}
    if(!found)break;
    cols.push(found);end+=n;
  }
  if(cols.length<2||!cols.some(c=>c.kind==='ref')||!cols.some(c=>c.kind!=='ref'))return null;
  const names=cols.filter(c=>c.kind!=='ref').map(c=>c.field);
  if(new Set(names).size!==names.length)return null;
  return {cols,end};
}
function valueFor(col,line){
  const value=clean(line);if(missing.test(value))return {valid:true,facts:[]};
  if(code.test(value))return {valid:false};
  if(col.kind==='numeric'){
    const m=col.field==='diameter'?metric.exec(value):null;
    if(m)return {valid:true,facts:[['thread','M'+formatted(value.replace(/^M\s*[-–]?\s*/i,''))],['diameter',fmtUnit(m[1],col.unit)]]};
    if(!dimensions.test(value))return {valid:false};
    return {valid:true,facts:[[col.field,fmtUnit(value,col.unit)]]};
  }
  if(col.field==='thread'&&metric.test(value))return {valid:true,facts:[['thread','M'+formatted(value.replace(/^M\s*[-–]?\s*/i,''))]]};
  if(col.field==='thread'&&dimensions.test(value))return {valid:true,facts:[['thread',formatted(value)]]};
  if(col.field==='size'&&/^(?:XXS|XS|S|M|L|XL|XXL|[2-7]XL|\d{1,3}(?:[.,]\d+)?)$/i.test(value))return {valid:true,facts:[['size',value.toUpperCase()]]};
  if(col.field==='grade'&&/^\d{1,2}(?:[.,]\d)?$/.test(value))return {valid:true,facts:[['grade',formatted(value)]]};
  if(col.field==='base'&&/^[A-Z\d][A-Z\d .+/-]{1,14}$/i.test(value))return {valid:true,facts:[['base',value]]};
  if(col.field==='lamp'&&/^[A-Z\d][A-Z\d .+/-]{1,14}$/i.test(value))return {valid:true,facts:[['lamp',value]]};
  // For named textual columns accept a short cell, not a sentence, section or narrative.
  if(['colour','material','finish','grade'].includes(col.field)&&/^[\p{L}\d][\p{L}\d .,%+/-]{0,45}$/u.test(value)&&!/^ref\b|\b(?:medidas?|caracteristicas?|aplicacoes?|nota|familia|consultar)\b/i.test(folded(value)))return {valid:true,facts:[[col.field,value]]};
  return {valid:false};
}
function strictRows(lines,pos,cols,known,emit){
  const rows=[];let end=pos;
  for(let j=pos;j+cols.length<=lines.length;){
    const refs=[],facts=[];let ok=true;
    for(let k=0;k<cols.length;k++){
      const c=cols[k],s=lines[j+k];
      if(c.kind==='ref'){
        const ref=fullCode(s,known);
        if(ref)refs.push([ref,c.facts]);else if(!missing.test(s)&&!code.test(s)){ok=false;break;}
      }else{
        const v=valueFor(c,s);if(!v.valid){ok=false;break;}
        facts.push(...v.facts);
      }
    }
    if(!ok||!refs.length||!facts.length)break;
    rows.push({refs,facts});j+=cols.length;end=j;
  }
  // Two valid rows establish alignment; a single row is accepted only with at
  // least three individually labelled, validated characteristics.
  if(rows.length<2&&!(rows.length===1&&cols.filter(c=>c.kind!=='ref').length>=3&&rows[0].facts.length>=3))return pos;
  for(const {refs,facts} of rows)for(const [ref,individual] of refs)emit(ref,[...facts,...individual]);
  return end;
}
function screwMatrix(lines,pos,cols,known,emit,allowMerged){
  const non=cols.filter(c=>c.kind!=='ref'),refCols=cols.filter(c=>c.kind==='ref');
  if(non.length!==2||non[0].field!=='diameter'||non[1].field!=='length'||!non[1].unit)return pos;
  // Only a contiguous block of reference columns, either before or after diameter + length.
  const refFirst=cols[0].kind==='ref';
  if((refFirst?cols.slice(0,refCols.length):cols.slice(2)).some(c=>c.kind!=='ref'))return pos;
  if((refFirst?cols.slice(refCols.length):cols.slice(0,2)).some(c=>c.kind==='ref'))return pos;
  const rows=[];let end=pos,diameter=null,lastLength=-Infinity;
  const readDimensions=j=>{const values=[];while(j<lines.length&&values.length<3&&!fullCode(lines[j],known)&&(!Number.isNaN(finitePositive(lines[j]))||metric.test(lines[j])))values.push(lines[j++]);return {values,j};};
  const readReferences=j=>{const refs=[];while(j<lines.length&&refs.length<=refCols.length){const ref=fullCode(lines[j],known);if(!ref&&!missing.test(lines[j])&&!code.test(lines[j]))break;refs.push(ref);j++;}return {refs,j};};
  for(let j=pos;j<lines.length;){
    let refs,values,next;
    if(refFirst){const block=readReferences(j),nums=readDimensions(block.j);refs=block.refs;values=nums.values;next=nums.j;}
    else{const nums=readDimensions(j),block=readReferences(nums.j);refs=block.refs;values=nums.values;next=block.j;}
    if(!refs.some(Boolean)||refs.length>refCols.length||!values.length||values.length>2||next===j)break;
    const len=finitePositive(values.at(-1));if(!Number.isFinite(len)||len<=0)break;
    if(values.length===2){
      const candidate=values[0],value=finitePositive(candidate);
      if(!(value>0)&&!metric.test(candidate))break;
      if(diameter!==null&&candidate===diameter&&len<=lastLength)break;
      diameter=candidate;
    }else if(!allowMerged||diameter===null||len<=lastLength)break;
    const diam=valueFor(non[0],diameter),length=valueFor(non[1],values.at(-1));
    if(!diam.valid||!length.valid)break;
    lastLength=len;
    rows.push({refs,facts:[...diam.facts,...length.facts]});end=next;j=next;
  }
  if(rows.length<2)return pos;
  for(const row of rows)row.refs.forEach((ref,k)=>{if(ref)emit(ref,[...row.facts,...(row.refs.length===refCols.length?refCols[k].facts:[])]);});
  return end;
}
const specs={
  'cor':'colour','aspeto':'appearance','aspecto':'appearance','odor':'odour','composicao':'composition','material':'material',
  'conteudo':'capacity','capacidade':'capacity','volume':'capacity','peso':'weight','peso liquido':'weight',
  'medida':'measure','medidas':'measure','dimensoes':'measure','comprimento':'length','largura':'width','altura':'height','espessura':'thickness',
  'temperatura de utilizacao':'workingTemperature','temperatura de trabalho':'workingTemperature','resistencia a temperatura':'temperatureResistance',
  'temperatura de conservacao':'storageTemperature','temperatura de armazenamento':'storageTemperature',
  'folga maxima':'maxGap','pressao de trabalho':'pressure','pressao maxima':'pressure','tensao':'voltage','potencia':'power','corrente':'current',
  'densidade':'density','viscosidade':'viscosity','tempo de secagem':'dryingTime','tempo de cura':'curingTime','tempo de trabalho':'workingTime','tempo de utilizacao':'workingTime',
  'ph':'ph','norma':'norm','normas':'norm','temperatura de cor':'colourTemp','casquilho':'base','fluxo luminoso':'luminousFlux',
};
const labelledText=new Set(['colour','appearance','odour','composition','material','norm','base']);
function oneProductSpecs(lines,page,known,tariff,emit){
  // All exact printed references must identify a single article: adjacent product
  // blocks, kits and accessories with their own printed references are excluded.
  const printed=new Set();
  const add=ref=>{if(ref)printed.add(ref);};
  for(const line of lines){
    add(fullCode(line,known));
    for(const m of line.matchAll(/(?<![\d])\d{5,10}(?:-\d{2,3})?(?!\d)/g))if(known.has(m[0])||tariff.has(m[0]))add(m[0]);
    for(const m of line.matchAll(/(?<!\d)(\d{3}) (\d{2,7})(?!\d)/g)){const ref=m[1]+m[2];if(known.has(ref)||tariff.has(ref))add(ref);}
  }
  if(printed.size!==1||known.size!==1||lines.filter(s=>/^caracteristicas\s*:?$/i.test(folded(s))).length>1)return;
  const ref=[...printed][0];if(!lines.some(s=>fullCode(s,known)===ref))return;
  const starts=lines.map((s,i)=>/^caracteristicas tecnicas\s*:?$/i.test(folded(s))?i:-1).filter(i=>i>=0);
  if(starts.length!==1)return;
  const facts=[];
  for(let i=starts[0]+1;i<Math.min(lines.length,starts[0]+30);i++){
    const line=lines[i];if(fullCode(line,known)||/^(?:APLICAÇÕES|MODO (?:DE )?(?:USO|UTILIZAÇÃO)|CARACTERÍSTICAS|REF\.?|ATENÇÃO|NOTA)\b/iu.test(line))break;
    const m=/^([^:]{2,45})\s*:\s*(.{1,80})$/.exec(line);if(!m)continue;
    const field=Object.hasOwn(specs,folded(m[1]))?specs[folded(m[1])]:null;if(!field)continue;
    let value=m[2].trim().replace(/\.$/,'');
    if(['composition','material'].includes(field)&&(/(?:[,;:/-]|\b(?:e|ou|de|com))$/i.test(value)||(value.match(/\(/g)||[]).length!==(value.match(/\)/g)||[]).length||(/^[a-záàâãéêíóôõúç]/u.test(lines[i+1]||'')&&!/^[^:]{2,45}:/.test(lines[i+1]||''))))continue;
    if(!labelledText.has(field)&&!/[0-9]/.test(value))continue;
    if(!labelledText.has(field)&&!/[\p{L}°º%]/u.test(value)&&!dimensions.test(value)&&field!=='ph')continue;
    if(!labelledText.has(field)&&field==='capacity'&&!/\b(?:ml|l|lt|kg|g)\b/i.test(value))continue;
    // Avoid treating a specific metric or a technical prose statement as a bare number.
    if(/\b(?:ver|consultar|vari[aá]vel|depende|exemplo)\b/i.test(value))continue;
    if(['workingTemperature','storageTemperature','temperatureResistance'].includes(field)&&!/^\s*(?:de\s+|at[eé]\s+|m[aá]x\.?\s*)?[+−-]?\d+(?:[.,]\d+)?(?:\s*[°º]\s*C)?(?:\s*(?:a|até|\/|\+|–|-)\s*[+−-]?\d+(?:[.,]\d+)?\s*)?[°º]\s*C\s*$/iu.test(value))continue;
    if(field==='weight'&&/\b(?:g|gr|kg)\s*\/\s*m[²2]/i.test(value))facts.push(['grammage',value]);
    else if(field==='capacity'&&/\b(?:kg|g)\b/i.test(value))facts.push(['weight',value]);else facts.push([field,value]);
  }
  emit(ref,facts);
}
function sizes(lines,known,emit){
  const isSize=/^(?:XXS|XS|S|M|L|XL|XXL|[2-7]XL)$/i;
  const colour=s=>/^(?:branco|preto|vermelho|azul(?:[ãa]o| escuro| marinho| claro)?|cinzento(?: chumbo| claro| escuro)?|bege|verde(?: escuro| claro)?|amarelo(?: fluor)?|laranja(?: fluor)?|cor de laranja|rosa|castanho|marinho|bordeaux)$/iu.test(s);
  for(let i=0;i<lines.length;i++){
    if(!isSize.test(lines[i])||i>0&&isSize.test(lines[i-1]))continue;
    let j=i;const order=[];while(j<lines.length&&isSize.test(lines[j]))order.push(lines[j++].toUpperCase());
    if(order.length<3||order.length>12||new Set(order).size!==order.length)continue;
    const rows=[];
    while(j<lines.length){
      let c=lines[j++];if(j<lines.length&&colour(c+' '+lines[j]))c+=' '+lines[j++];
      if(!colour(c))break;
      const refs=[];while(j<lines.length&&refs.length<=order.length){const ref=fullCode(lines[j],known);if(!ref&&!missing.test(lines[j])&&!code.test(lines[j]))break;refs.push(ref);j++;}
      if(refs.length!==order.length||!refs.some(Boolean))break;
      rows.push({c,refs});
    }
    // Repeated rows establish the size order; no inference when codes are output
    // in a later unrelated block or one column/colour is omitted.
    if(rows.length<2)continue;
    for(const {c,refs} of rows)refs.forEach((ref,k)=>{if(ref)emit(ref,[['size',order[k]],['colour',c]]);});
  }
}
function screwTitleNorm(lines){
  // Attribute a standard only when a single, all-uppercase printed screw title
  // states it. A reference to another standard in explanatory prose is not a title.
  const titles=lines.map((s,i)=>({s,i})).filter(({s})=>/^PARAFUSOS?\b/u.test(s)&&s===s.toUpperCase());
  if(titles.length!==1)return null;
  const {s,i}=titles[0];
  let heading=s;
  if(!/\b(?:DIN|ISO|EN)\s*\d/.test(heading)&&i+1<lines.length&&lines[i+1]===lines[i+1].toUpperCase()&&lines[i+1].length<=65&&!/^(?:CARACTER|APLICA|REF\b|MEDIDAS?\b)/.test(lines[i+1]))heading+=' '+lines[i+1];
  const norms=[...heading.matchAll(/\b((?:DIN|ISO|EN)\s+\d{3,5}(?:[-:]\d{1,4})?)(?![\dA-Z])/g)].map(m=>m[1]);
  return norms.length===1?norms[0]:null;
}
function scanPage(page,known,tariff,emit,slug){
  const lines=String(page.text||'').split(/\r?\n/).map(clean).filter(Boolean);
  // Work with exact standalone, printed real SKUs even where the generated page
  // index has omitted the reference. Never use product names or tariff features.
  const all={has:ref=>known.has(ref)||tariff.has(ref)};
  for(const line of lines){const ref=fullCode(line,all);if(ref)known.add(ref);}
  if(!known.size)return;
  const screwNorm=screwTitleNorm(lines);
  const clamp=lines.some(s=>/^ABRAÇADEIRAS?\s+(SGT|NR|ABA)\s+W[1-5]$/iu.test(s));
  for(let i=0;i<lines.length;i++){
    const h=headers(lines,i);if(!h)continue;
    // This special layout requires the previously reviewed merged clamp parser.
    if(clamp&&h.cols.some(c=>c.field==='measure')&&h.cols.some(c=>c.field==='width')){i=h.end-1;continue;}
    const allowMerged=lines.some(s=>/^PARAFUSOS?\b/u.test(s))&&h.cols.some(c=>c.field==='diameter'&&c.label==='ø')&&h.cols.some(c=>c.field==='length'&&c.label==='l');
    const dimensionTable=h.cols.some(c=>c.field==='diameter')&&h.cols.some(c=>c.field==='length');
    const tableEmit=screwNorm&&dimensionTable?(ref,facts)=>emit(ref,[...facts,['norm',screwNorm]]):emit;
    const end=screwMatrix(lines,h.end,h.cols,known,tableEmit,allowMerged);
    if(end>h.end){i=end-1;continue;}
    const strict=strictRows(lines,h.end,h.cols,known,tableEmit);
    if(strict>h.end)i=strict-1;
    else i=h.end-1;
  }
  oneProductSpecs(lines,page,known,tariff,emit);
  if(/roupa|vestuario|workwear|ropa/i.test(slug))sizes(lines,known,emit);
}
module.exports={scanPage};
