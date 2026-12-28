/* Reference-level characteristics from original catalogue rows and reviewed tables.
   No tariff/name guesses, page-wide propagation, OCR candidates or promotional data. */
(function(root){
  'use strict';
  const labels = {
    ral:'Código RAL', paintFormat:'Formato da tinta', fittingType:'Tipo de racor', diameter1:'Diâmetro D1', diameter2:'Diâmetro D2', fuseType:'Tipo de fusível', acPressure:'Tipo de pressão A/C', refrigerant:'Gás refrigerante', innerInch:'Diâmetro interior (polegadas)', thicknessInch:'Espessura (polegadas)', trStandard:'Norma TR', etrto:'Norma ETRTO', rimHole:'Diâmetro da jante', usefulLength:'Comprimento útil', teethPerInch:'Dentes por polegada', flow:'Caudal', precut:'Pré-corte', driveType:'Encaixe', format:'Formato', clampType:'Tipo de abraçadeira', clampClass:'Classe de material (W)', range:'Intervalo de medida',
    diameter:'Diâmetro', inner:'Diâmetro interior', outer:'Diâmetro exterior', width:'Largura',
    length:'Comprimento', height:'Altura', thickness:'Espessura', pitch:'Passo', measure:'Medida',
    thread:'Rosca', material:'Material', ringMaterial:'Material do anel', upperMaterial:'Material da parte superior', finish:'Acabamento',
    norm:'Norma indicada', grade:'Classe', colour:'Cor', voltage:'Tensão', power:'Potência',
    current:'Corrente', pressure:'Pressão', temperature:'Temperatura', colourTemp:'Temperatura de cor',
    luminousFlux:'Fluxo luminoso', base:'Casquilho', lamp:'Tipo de lâmpada', capacity:'Capacidade',
    weight:'Peso', torque:'Binário', angle:'Ângulo', size:'Tamanho', application:'Aplicação indicada',
    protection:'Proteção', regulation:'Regulação', bobine:'Comprimento da bobine', hose:'Comprimento da mangueira',
    grain:'Grão', holeDiameter:'Diâmetro do orifício', maxLoad:'Carga máxima', keySize:'Medida da chave',
    crossSection:'Secção', poles:'Número de polos', teeth:'Número de dentes', speed:'Velocidade',
    appearance:'Aspeto', odour:'Odor', composition:'Composição', workingTemperature:'Temperatura de utilização',
    storageTemperature:'Temperatura de conservação', temperatureResistance:'Resistência à temperatura', grammage:'Gramagem', maxGap:'Folga máxima', density:'Densidade', viscosity:'Viscosidade',
    dryingTime:'Tempo de secagem', curingTime:'Tempo de cura', workingTime:'Tempo de trabalho', ph:'pH',
  };
  const order=Object.keys(labels);
  const text=s=>String(s??'').normalize('NFC').replace(/\u00a0/g,' ').trim();
  const plain=s=>text(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
  const number='[+−-]?\\d+(?:[.,]\\d+)?';
  const numeric=number+'(?:\\s*(?:[x×/±–-]|a)\\s*'+number+')*';
  const valuePattern=new RegExp('^'+numeric+'$','i');
  const isCode=s=>/^[0-9]{5,10}(?:-\d{2,3})?$/.test(s);
  const n=s=>text(s).replace(/(\d)\.(?=\d)/g,'$1,').replace(/\s*[x×]\s*/gi,' × ')
    .replace(/(\d)\s*[-–]\s*(?=\d)/g,'$1–').replace(/\s+/g,' ');
  function unitValue(v,u){return n(v)+(u?' '+({v:'V',w:'W',a:'A',l:'L',k:'K',nm:'Nm','°c':'°C'}[u.toLowerCase()]||u):'');}
  const excluded=/^(?:monthly|tools|volume|sortidos|promoc|ofertas|novos-gadgets|tarifa|descont|top-vendas)/i;
  const sourceKey=r=>r[0]+'\0'+r[1]+'\0'+r[2]+'\0'+r[3];
  function cleanValue(value){
    const v=text(value).replace(/\s+/g,' ');
    return v && v.length<=90 && !/^(?:[-–—]+|n\.?\s*a\.?|s\/?d|não indicado|sob consulta)$/i.test(v)?v:null;
  }
  function fieldFromLabel(label){
    const p=plain(label);
    if(/^(?:normas?|certificacoes?)(?: indicada.*)?$/.test(p))return 'norm';
    if(/^material(?: indicado)?$/.test(p))return 'material';
    if(/^material (?:da parte superior|do corte|do cabedal)$/.test(p))return 'upperMaterial';
    if(/^material do anel$/.test(p))return 'ringMaterial';
    if(/^acabamento$/.test(p))return 'finish';
    if(/^cor$/.test(p))return 'colour';
    if(/^casquilho$/.test(p))return 'base';
    if(/^regulacao$/.test(p))return 'regulation';
    if(/^protecao$/.test(p))return 'protection';
    if(/^tamanho(?: desta referencia)?$/.test(p))return 'size';
    if(/^temperatura de cor$/.test(p))return 'colourTemp';
    if(/^fluxo luminoso$/.test(p))return 'luminousFlux';
    if(/^diametro interior$/.test(p))return 'inner';
    if(/^diametro exterior$/.test(p))return 'outer';
    if(/^diametro(?: × comprimento)?$/.test(p))return p.includes('×')?'measure':'diameter';
    if(/^largura(?: do anel| da banda| da cinta)?$/.test(p))return 'width';
    if(/^comprimento$/.test(p))return 'length';
    if(/^altura$/.test(p))return 'height';
    if(/^espessura$/.test(p))return 'thickness';
    if(/^passo$/.test(p))return 'pitch';
    if(/^rosca$/.test(p))return 'thread';
    if(/^medida(?: indicada)?$/.test(p))return 'measure';
    if(/^tensao$/.test(p))return 'voltage';
    if(/^potencia$/.test(p))return 'power';
    if(/^corrente$/.test(p))return 'current';
    if(/^pressao(?: maxima de trabalho)?$/.test(p))return 'pressure';
    if(/^temperatura(?: de trabalho)?$/.test(p))return 'temperature';
    if(/^capacidade$/.test(p))return 'capacity';
    if(/^peso$/.test(p))return 'weight';
    if(/^classe(?: de protecao| de seguranca)?$|^categoria de protecao$/.test(p))return 'grade';
    if(/^angulo(?: de abertura)?$/.test(p))return 'angle';
    if(/^aplicacao(?: indicada)?$/.test(p))return 'application';
    if(/^longitude bobine$|^comprimento da bobine$|^bobine$/.test(p))return 'bobine';
    if(/^metro de mangueira$|^comprimento de mangueira$/.test(p))return 'hose';
    return null;
  }
  // An exact reference-bearing line may explicitly contain units, codes or named fields.
  // A bare number is never interpreted as an unspecified diameter/length.
  function rowFacts(payload){
    const facts=[];
    const add=(k,v)=>{v=cleanValue(v);if(v)facts.push([k,v]);};
    const s=text(payload);
    if(!s||s.length>350)return facts;
    // Explicit field labels: bounded by punctuation, never attribute the neighbouring row.
    for(const m of s.matchAll(/(?:^|[;|·]\s*)([^:;|·]{2,45}):\s*([^;|·]{1,90})(?=$|[;|·])/gu)){
      const key=fieldFromLabel(m[1]);
      if(key)add(key,m[2]);
    }
    const units={v:'voltage',w:'power',a:'current',ml:'capacity',l:'capacity',lt:'capacity',
      kg:'weight',g:'weight',gr:'weight',bar:'pressure',k:'colourTemp',lm:'luminousFlux',nm:'torque','°c':'temperature'};
    const unitRe=new RegExp('(?<![\\p{L}\\d.,])('+numeric+')\\s*(°C|ml|lt|kg|gr|bar|lm|Nm|V|W|A|K|L|g)(?![\\p{L}\\d])','gu');
    for(const m of s.matchAll(unitRe)){
      if(m[2]==='A'&&/^\s*\d/.test(s.slice(m.index+m[0].length)))continue;
      add(units[m[2].toLowerCase()],unitValue(m[1],m[2]));
    }
    const namedRe=new RegExp('(?<![\\p{L}])((?:di[âa]metro (?:interior|exterior)|di[âa]metro|largura(?: do anel| da banda| da cinta)?|comprimento|altura|espessura|passo))\\s*[:=]?\\s*('+numeric+')\\s*(mm|cm|m)(?![\\p{L}\\d])','giu');
    for(const m of s.matchAll(namedRe))add(fieldFromLabel(m[1]),unitValue(m[2],m[3]));
    // Explicit x-separated dimensions or an interval with a printed unit.
    for(const m of s.matchAll(/(?<![\p{L}\d.,])(\d+(?:[.,]\d+)?(?:\s*[x×]\s*\d+(?:[.,]\d+)?)+)\s*(mm|cm)(?![\p{L}\d])/giu))add('measure',unitValue(m[1],m[2]));
    for(const m of s.matchAll(/(?<![\p{L}\d.,])(\d+(?:[.,]\d+)?\s*[-–]\s*\d+(?:[.,]\d+)?)\s*(mm|cm)(?![\p{L}\d])/giu))add('range',unitValue(m[1],m[2]));
    for(const m of s.matchAll(/(?<![\p{L}\d])((?:DIN|ISO|EN|SAE)\s*(?:[A-Z]\s*)?\d{2,6}(?:[-:.]\d{1,4})?)(?![\p{L}\d])/giu)){
      if(!/\b(?:não|nao|sem)\b/i.test(s.slice(Math.max(0,m.index-30),m.index)))add('norm',m[1].toUpperCase().replace(/\s+/g,' '));
    }
    const fastener=/^(?:parafusos?|porcas?|tornillos?)\b/i.test(s)||/\brosca\s*[:=]?\s*M\d/i.test(s);
    if(fastener){
      for(const m of s.matchAll(/(?<![\p{L}\d])M\s*(\d+(?:[.,]\d+)?)(?![\p{L}\d])/giu))add('thread','M'+n(m[1]));
    }
    if(/^(?:l[aâ]mpadas?|bombillas?|halog[ée]n[ao]s?)\b/i.test(s)||/\btipo de l[aâ]mpada\s*[:=]/i.test(s)){
      for(const m of s.matchAll(/(?<![\p{L}\d])(?:H[1-9]|H1[0-9]|HB[1-5]|D[1-8][RS]|P21W|P21\/5W|W5W|R5W|R10W|PY21W|T4W)(?![\p{L}\d])/giu))add('lamp',m[0].toUpperCase());
    }
    for(const m of s.matchAll(/(?<![\p{L}\d])M\s*(\d+(?:[.,]\d+)?(?:\s*[x×]\s*\d+(?:[.,]\d+)?)+)(?![\p{L}\d])/giu)) {
      if(fastener)add('measure','M'+n(m[1]));
    }
    for(const m of s.matchAll(/(?:Ø|⌀)\s*(\d+(?:[.,]\d+)?)\s*(mm|cm)(?![\p{L}\d])/giu))add('diameter',unitValue(m[1],m[2]));
    const namedMaterial=s.match(/^(?:parafusos?|porcas?|anilhas?|rebites?|abraçadeiras?|braçadeiras?|mangueiras?|arruelas?)\s+(?:(?:de|em)\s+)?(aço inoxidável(?: AISI \d{3})?|aço inox|inox|aço|alumínio|latão|cobre|nylon|borracha|nitrilo|PVC)(?![\p{L}])/iu);
    if(namedMaterial)add('material',namedMaterial[1]);
    return facts;
  }
  // Accept a numeric table only when every column has an explicit supported label and unit.
  function columns(header){
    let rest=plain(header).replace(/^ref(?:erencias?)?\.?\s*/,'').trim();
    const out=[];
    const re=/^((?:diametro (?:interior|exterior)|diametro|ø|medida|largura(?: do anel| da banda| da cinta)?|comprimento|altura|espessura|passo|longitude bobine|metro de mangueira|pressao|potencia|tensao|corrente|capacidade|peso|temperatura|fluxo luminoso|angulo))\s*\((mm|cm|m|ml|l|kg|g|bar|v|w|a|k|lm|°c|°)\)\s*/;
    while(rest){
      const m=re.exec(rest);if(!m)return [];
      const field=m[1]==='ø'?'diameter':fieldFromLabel(m[1]);
      if(!field||out.some(([k])=>k===field))return [];
      out.push([field,m[2]]);rest=rest.slice(m[0].length);
    }
    return out.length&&out.length<=7?out:[];
  }
  function referenceLine(line){
    const m=/^(?:(?:REF(?:ERÊNCIAS?)?\.?|COD(?:IGO)?\.?)\s*[:.]?\s*)?([0-9]{5,10}(?:-\d{2,3})?)(?=\s|$|:)(?:\s*:?\s*)(.*)$/iu.exec(line);
    return m?[m[1],m[2]]:null;
  }
  const splitLines=s=>String(s||'').split(/\r?\n/).map(text).filter(Boolean);
  function parseTables(lines,known,emit){
    for(let i=0;i<lines.length;i++){
      if(!/^REF(?:ERÊNCIAS?)?\.?\s*(?:$|\S)/iu.test(lines[i]))continue;
      // Do not mistake "referência de acessório" or a reference-bearing row for a header.
      if(referenceLine(lines[i]))continue;
      let first=i+1;
      while(first<Math.min(lines.length,i+18)&&!referenceLine(lines[first]))first++;
      if(first>=Math.min(lines.length,i+18))continue;
      const cols=columns(lines.slice(i,first).join(' '));
      if(!cols.length)continue;
      if(cols.length===2&&cols[0][0]==='measure'&&cols[1][0]==='width'&&
         lines.some(line=>/^ABRAÇADEIRAS?\s+(SGT|NR|ABA)\s+W[1-5]$/iu.test(line)))continue;
      // Merged cells need their own reviewed parser; generic tables require all values per row.
      for(let j=first;j<lines.length;){
        const row=referenceLine(lines[j]);if(!row)break;
        const [ref,tail]=row;
        let values=[],end=j+1;
        if(tail){
          values=tail.split(/\t+| {2,}/).map(text);
          if(values.length===1&&cols.length>1)values=tail.split(/\s+/);
        }else{
          while(end<lines.length&&values.length<cols.length&&!referenceLine(lines[end])&&valuePattern.test(lines[end]))values.push(lines[end++]);
        }
        if(values.length!==cols.length||values.some(v=>!valuePattern.test(v)))break;
        // An additional unlabelled value makes the column association uncertain.
        if(end<lines.length&&!referenceLine(lines[end])&&valuePattern.test(lines[end]))break;
        if(known.has(ref))emit(ref,cols.map(([k,u],kIndex)=>[k,unitValue(values[kIndex],u)]));
        j=end;
      }
    }
  }
  function clampTable(lines,known,emit){
    const title=lines.find(line=>/^ABRAÇADEIRAS?\s+(SGT|NR|ABA)\s+W[1-5]$/iu.test(line));
    if(!title)return;
    const [,type,grade]=title.match(/^ABRAÇADEIRAS?\s+(SGT|NR|ABA)\s+(W[1-5])$/iu);
    const widths=new Set(lines.flatMap(line=>{
      const m=line.match(/^ANEL\s+(\d+(?:[.,]\d+)?)\s*mm\s+W[1-5]$/iu);
      return m?[n(m[1])]:[];
    }));
    if(!widths.size)return;
    const all=lines.map(plain);
    const ring=lines.find(line=>/^Anel de aço inoxidável AISI\s*\d{3}\.?$/iu.test(line));
    const ringMaterial=ring?ring.replace(/^Anel de\s+/i,'').replace(/\.$/,''):all.some(line=>line.startsWith('o anel e fabricado em aluzinco'))?'Aluzinco':null;
    for(let i=0;i<lines.length;i++){
      if(!/^REF\.?$/i.test(lines[i]))continue;
      let j=i+1;
      while(j<Math.min(i+10,lines.length)&&!referenceLine(lines[j]))j++;
      if(plain(lines.slice(i,j).join(' ')).replace(/\s+/g,' ')!=='ref. medida (mm) largura do anel (mm)' &&
         plain(lines.slice(i,j).join(' '))!=='ref medida (mm) largura do anel (mm)')continue;
      let width;const seenWidths=new Set(),confirmed=[];
      for(;j<lines.length;){
        const row=referenceLine(lines[j]);if(!row)break;
        const [ref,tail]=row;let range=tail,end=j+1;
        if(!range&&end<lines.length)range=lines[end++];
        if(!/^\d+(?:[.,]\d+)?\s*[-–]\s*\d+(?:[.,]\d+)?$/.test(range))break;
        if(end<lines.length&&widths.has(n(lines[end]))){width=n(lines[end++]);seenWidths.add(width);}
        // The printed, merged width cell applies to the following rows until the next width cell.
        // Never reconstruct a reference code or infer width from its family prefix.
        if(known.has(ref)&&width){
          const facts=[['clampType',type.toUpperCase()],['clampClass',grade.toUpperCase()],
            ['range',unitValue(range,'mm')],['width',unitValue(width,'mm')]];
          if(ringMaterial)facts.push(['ringMaterial',ringMaterial]);
          confirmed.push([ref,facts]);
        }
        j=end;
      }
      // A broken/truncated extracted table must not silently carry the last width into another block.
      if([...widths].every(value=>seenWidths.has(value)))for(const [ref,facts] of confirmed)emit(ref,facts);
    }
  }
  function buildIndex(catalogues, brands={}, lighting={}, tariff=new Map()){
    const out=Object.create(null),pagesBySlug=new Map();
    const extension=typeof module==='object'&&module.exports?require('./guided-table-extraction.js'):null;
    const layouts=typeof module==='object'&&module.exports?require('./guided-layout-extraction.js'):null;
    let matchedLayouts=0; const positionRefs=new Set();
    function add(ref,facts,slug,page){
      if(!isCode(ref)||!Number.isSafeInteger(page)||page<1||excluded.test(slug))return;
      const bucket=out[ref]??=[];
      for(const [key,value] of facts){
        const val=cleanValue(value);if(!val||!key)continue;
        const row=[key,val,slug,page];
        if(!bucket.some(r=>sourceKey(r)===sourceKey(row)))bucket.push(row);
      }
    }
    for(const {slug,pages} of catalogues){
      if(excluded.test(slug))continue;
      pagesBySlug.set(slug,new Map(pages.map(pg=>[pg.page,pg])));
      for(const page of pages){
        if(page.reference_method==='rejected_misattribution'||page.text_source==='ocr'||!page.text)continue;
        const known=new Set((page.references||[]).map(String).filter(isCode));
        const lines=splitLines(page.text);
        // Some digital catalogue indexes miss printed full reference codes. Accept only an
        // exact leading printed code and an existing real SKU; never reconstruct from a family.
        for(const line of lines){
          const ref=referenceLine(line)?.[0];
          if(ref&&tariff.has(ref))known.add(ref);
        }
        const emit=(ref,facts)=>add(ref,facts,slug,page.page);
        if(!/ocr/i.test(String(page.text_source||'')))extension?.scanPage(page,new Set(known),tariff,emit,slug);
        const verified=layouts?.scanLayout(page,slug,known,tariff);
        // Accept an existing tariff code only when it is printed in the exact verified cell.
        if(verified)for(const ref of verified.keys())known.add(ref);
        if(!known.size)continue;
        for(const line of lines){
          const row=referenceLine(line);
          if(!row||!known.has(row[0])||!row[1])continue;
          // If two printed catalogue codes share a line, their attributes cannot be apportioned.
          if(referenceLine(row[1]) || [...row[1].matchAll(/(?<![\d])\d{5,10}(?:-\d{2,3})?(?!\d)/g)].some(m=>known.has(m[0])))continue;
          emit(row[0],rowFacts(row[1]));
        }
        // Explicit heading-derived values are safe only for a single confirmed reference,
        // when the heading is literally present in the PDF text and the full reference is printed.
        if(known.size===1&&page.title){
          const ref=[...known][0];
          if(lines.some(l=>plain(l)===plain(page.title))&&lines.some(l=>referenceLine(l)?.[0]===ref))
            emit(ref,rowFacts(page.title));
        }
        parseTables(lines,known,emit);
        clampTable(lines,known,emit);
        // Where exact position-verified evidence exists it takes precedence over
        // text-order parsers for the same field, catalogue and page only.
        if(verified?.size){
          matchedLayouts++;
          for(const [ref,facts] of verified){
            positionRefs.add(ref);
            const fields=new Set(facts.map(([field])=>field));
            if(out[ref])out[ref]=out[ref].filter(row=>row[2]!==slug||row[3]!==page.page||!fields.has(row[0]));
            emit(ref,facts);
          }
        }
      }
    }
    // Existing reviewed washer tables: exact reference and printed column, no inferred dimensions.
    for(const [ref,[id,finish,values]] of Object.entries(brands.catalogue?.refs||{})){
      const t=brands.catalogue.tables[id];if(!t||!pagesBySlug.get(t.slug)?.has(t.page))continue;
      const facts=t.columns.flatMap((column,i)=>values[i]?[[('column:'+column),String(values[i])]]:[]);
      if(t.norm)facts.push(['norm',t.norm]);if(finish)facts.push(['finish',finish]);
      add(ref,facts,t.slug,t.page);
    }
    // Reviewed lighting variants: only values common to every printed model of a duplicated ref.
    for(const [ref,article] of Object.entries(lighting)){
      if(!pagesBySlug.get(article.slug)?.get(article.page)?.references?.map(String).includes(ref)||!article.models?.length)continue;
      const common=article.models[0].sections.filter(([k,v])=>article.models.every(model=>model.sections.some(([a,b])=>a===k&&b===v)));
      if(article.models.length>1&&out[ref]){
        const shared=new Set(common.map(([k])=>fieldFromLabel(k)).filter(Boolean));
        const ambiguous=new Set(article.models.flatMap(model=>model.sections.map(([k])=>fieldFromLabel(k))).filter(k=>k&&!shared.has(k)));
        out[ref]=out[ref].filter(row=>!ambiguous.has(row[0]));
      }
      add(ref,common.flatMap(([k,v])=>fieldFromLabel(k)?[[fieldFromLabel(k),v]]:[]),article.slug,article.page);
    }
    // Sparco sheets have been reviewed against the original catalogue/model/page.
    for(const [ref,sheet] of Object.entries(brands.sparcoSheets||{})){
      const source=pagesBySlug.get('calcado-sparco')?.get(sheet.page);
      if(!source||source.reference_method==='rejected_misattribution')continue;
      const facts=sheet.sections.flatMap(([key,value])=>{
        const field=fieldFromLabel(key);
        return field&&cleanValue(value)?[[field,value]]:[];
      });
      // The exact model reference may be a printed range, not a per-size commercial SKU.
      add(ref,facts,'calcado-sparco',sheet.page);
      const printed=/^(672\d{3,4})(\d{2})-(\d{2})$/.exec(ref);
      if(printed){
        // Exactly the size range printed in the reviewed model, and only existing SKU codes.
        const [,prefix,first,last]=printed;
        for(let size=Number(first);size<=Number(last);size++){
          const code=prefix+size;
          if(tariff.has(code))add(code,[...facts,['size',String(size)]],'calcado-sparco',sheet.page);
        }
      }
    }
    for(const ref of Object.keys(out))if(!out[ref].length)delete out[ref];
    if(typeof process==='object'&&process.env.VERCEL_ENV&&matchedLayouts)console.log('Pesquisa guiada por posição: '+matchedLayouts+' páginas confirmadas, '+positionRefs.size+' referências documentadas.');
    return out;
  }
  function createGuide(index={}){
    const cache=new Map();
    function facts(ref,slug){
      const key=ref+'|'+(slug||'');if(cache.has(key))return cache.get(key);
      const groups=new Map();
      for(const row of Object.hasOwn(index,ref)?index[ref]:[]){
        if(slug&&row[2]!==slug)continue;
        const [field,value]=row;
        if(!groups.has(field))groups.set(field,new Map());
        const values=groups.get(field),canonical=plain(value).replace(/(\d)\.(?=\d)/g,'$1,').replace(/\s*([×–/])\s*/g,'$1').replace(/(\d)\s+(?=[a-z°])/g,'$1');
        if(!values.has(canonical))values.set(canonical,{value,sources:[]});
        values.get(canonical).sources.push({slug:row[2],page:row[3]});
      }
      // Differing scalar specs (including duplicate references with variants) are not a safe filter.
      // Standards explicitly printed beside a reference may coexist.
      for(const [field,values] of groups)if(field!=='norm'&&values.size>1)groups.delete(field);
      cache.set(key,groups);return groups;
    }
    const title=field=>field.startsWith('column:')?field.slice(7):labels[field]||field;
    const matches=(map,[field,value])=>map.get(field)?.has(value)||false;
    function apply(products,selected,slug){
      if(!selected.size)return products;
      return products.filter(p=>[...selected].every(choice=>matches(facts(String(p[0]),slug),choice)));
    }
    function facets(products,selected,slug){
      const groups=new Map(),eligible=new Map();
      let coverage=0,baseEligible=0;
      for(const product of products){
        const map=facts(String(product[0]),slug);
        const misses=[...selected].filter(choice=>!matches(map,choice));
        if(misses.length>1)continue;
        const only=misses[0]?.[0];
        if(!only){baseEligible++;if(map.size)coverage++;}
        else eligible.set(only,(eligible.get(only)||0)+1);
        for(const [field,values] of map){
          if(only&&only!==field)continue;
          const g=groups.get(field)||new Map();groups.set(field,g);
          for(const [key,data] of values){
            const v=g.get(key)||{value:key,label:data.value,count:0};
            v.count++;g.set(key,v);
          }
        }
      }
      const result=[];
      for(const [field,values] of groups){
        const total=baseEligible+(eligible.get(field)||0);
        const list=[...values.values()].sort((a,b)=>a.label.localeCompare(b.label,'pt',{numeric:true}));
        if(!selected.has(field)&&list.length===1&&list[0].count===total)continue;
        const max=Math.max(...list.map(v=>v.count));
        result.push({field,label:title(field),values:list,coverage:[...values.values()].reduce((s,v)=>s+v.count,0),total,max});
      }
      // Keep active choices removable, even after a legacy refinement empties their option list.
      for(const [field,value] of selected)if(!result.some(g=>g.field===field))
        result.push({field,label:title(field),values:[{value,label:value,count:0}],coverage:0,total:0,max:0});
      result.sort((a,b)=>Number(selected.has(b.field))-Number(selected.has(a.field))||
        (b.coverage/Math.max(1,b.total))-(a.coverage/Math.max(1,a.total))||
        ((order.indexOf(a.field)+1||999)-(order.indexOf(b.field)+1||999))||
        a.label.localeCompare(b.label,'pt'));
      return {groups:result,covered:coverage,total:baseEligible};
    }
    function evidence(ref,selected,slug){
      const map=facts(String(ref),slug);
      return [...selected].flatMap(([field,key])=>{
        const item=map.get(field)?.get(key);
        return item?[{label:title(field),value:item.value,sources:item.sources}]:[];
      });
    }
    return {apply,facets,evidence};
  }
  const api={buildIndex,createGuide,rowFacts,columns};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.BlinkerGuidedCharacteristics=api;
})(typeof globalThis==='object'?globalThis:this);
