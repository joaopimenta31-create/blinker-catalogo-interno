/* Position-verified catalogue layouts.
 *
 * The JSON recipes contain ONLY token positions, field/unit names and SHA-256
 * fingerprints of the page's normalized digital text. They store no references,
 * descriptions, catalogue content, PDFs or prices. Values are read at build time
 * from the site's existing protected catalogue indexes and checked against the
 * catalogue/tariff reference set. The layout is invalidated when the source
 * changes, so measurements cannot migrate to another article on revised pages.
 */
'use strict';
const {createHash}=require('node:crypto');
const path=require('node:path');
const fs=require('node:fs');
const folder=path.join(__dirname,'guided-layouts');
const manifest=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json'),'utf8'));
const layouts=new Map();
for(let i=0;i<manifest.shards;i++){
  const shard=JSON.parse(fs.readFileSync(path.join(folder,'layout-'+String(i).padStart(2,'0')+'.json'),'utf8'));
  for(const [hash,recipe] of Object.entries(shard))layouts.set(hash,recipe);
}
const clean=s=>String(s??'').normalize('NFC').replace(/\u00a0/g,' ').trim();
const tokens=s=>clean(s).split(/\s+/u).filter(Boolean);
const digest=words=>createHash('sha256').update(words.join(' '),'utf8').digest('hex');
const collapse=s=>clean(s).replace(/\s+/g,' ');
const printable=(s)=>s.length>0&&s.length<=90&&!/^[-–—]+$/.test(s);
function at(words,positions){
  const indices=Array.isArray(positions)?positions:[positions];
  if(!indices.length||indices.some(i=>!Number.isSafeInteger(i)||i<0||i>=words.length))return '';
  return indices.map(i=>words[i]).join(' ');
}
function format(field,value,unit,transform){
  value=collapse(value);
  if(!printable(value))return '';
  switch(transform){
    case 'capacity': value=value.replace(/\bML\b/i,'ml').replace(/\bl\b/i,'L');break;
    case 'paintFormat': value=/^spray$/i.test(value)?'Spray':/^l[ií]quid[oa]s?$/i.test(value)?'Líquida':'';break;
    case 'fuseType': value=value.replace(/^FUS[IÍ]VEL\s+/i,'').replace(/\s+\d+\s*V$/i,'').trim();break;
    case 'fuseVoltage': value=value.match(/(\d+)\s*V$/i)?.[1]+' V';if(value.startsWith('undefined'))return '';break;
    case 'grammage': value=value.replace(/\b(?:gr|g)\/m[²2]\.?$/i,'g/m²');break;
    case '':break;
    default:return '';
  }
  if(!printable(value))return '';
  if(field==='speed')value=value.replace(/(?<=\d)\.(?=\d{3}\b)/g,'');
  else if(['inner','outer','thickness','diameter','diameter1','diameter2','measure','length','usefulLength','width','crossSection','pressure','flow','rimHole','holeDiameter','keySize','precut'].includes(field)||field.startsWith('column:'))
    value=value.replace(/(\d)\.(?=\d)/g,'$1,').replace(/(?<=\d)\s*[x×]\s*(?=\d)/gi,' × ');
  if(unit){
    unit=unit.trim();
    // Headers may have a unit that is also printed in each cell. Do not append it twice.
    if(!value.toLowerCase().endsWith(unit.toLowerCase())){
      const separator=unit==='"'?'':' ';
      value+=separator+unit;
    }else if(unit==='A'&&/\dA$/i.test(value))value=value.replace(/A$/i,' A');
  }
  if(field==='teethPerInch')value=value.replace(/(\d)\s*-\s*(\d)/g,'$1–$2');
  if(field==='finish'||field==='fuseType'||field==='format'||field==='fittingType')
    value=value.slice(0,1).toUpperCase()+value.slice(1).toLowerCase();
  return printable(value)?value:'';
}
function readRecipe(words,recipe,known,tariff,meta=manifest){
  const result=new Map();
  for(const [refs,values] of recipe||[]){
    const ref=at(words,refs).replace(/[\s*]/g,'');
    if(!/^\d{5,10}(?:-\d{2,3})?$/.test(ref)||!known.has(ref)&&!tariff.has(ref))continue;
    for(const [fieldId,positions,unitId,transformId] of values){
      const key=meta.fields[fieldId],unit=meta.units[unitId],transform=meta.transforms[transformId];
      if(!key||unit===undefined||transform===undefined)continue;
      const value=format(key,at(words,positions),unit,transform);
      if(!value)continue;
      const list=result.get(ref)||[];
      if(!list.some(([k,v])=>k===key&&v===value))list.push([key,value]);
      result.set(ref,list);
    }
  }
  return result;
}
function scanLayout(page,slug,known,tariff){
  const expected=manifest.pages[slug]?.[String(page.page)];
  if(!expected||!page.text||page.reference_method==='rejected_misattribution'||/ocr/i.test(String(page.text_source||'')))return null;
  const words=tokens(page.text);
  if(digest(words)!==expected)return null;
  const recipe=layouts.get(expected);
  if(!recipe)return null;
  return readRecipe(words,recipe,known,tariff);
}
module.exports={scanLayout,readRecipe,format,digest,tokens};
