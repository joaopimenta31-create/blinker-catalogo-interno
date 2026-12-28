/* Vehicle finder: only catalogue-backed dimensions, never inferred fitment. */
(function(root){
  'use strict';
  function mount(data,actions){
    const finder=root.BlinkerWiperFitment.createFinder(data);
    const make=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=text;return el;};
    const button=(cls,text,click)=>{const el=make('button',cls,text);el.type='button';el.onclick=click;return el;};
    const shortcut=button('rq-wiper-shortcut','Escovas por veículo',()=>dialog.showModal());
    shortcut.setAttribute('aria-haspopup','dialog');
    const dialog=make('dialog','rq-wiper-dialog');
    dialog.setAttribute('aria-labelledby','rq-wiper-title');
    const header=make('header','rq-wiper-header');
    const title=make('h2','','Escovas por veículo');title.id='rq-wiper-title';
    const close=button('rq-wiper-close','Voltar',()=>dialog.close());
    header.append(title,close);
    const content=make('div','rq-wiper-content');
    const fields=make('div','rq-wiper-fields');
    function field(name,id){
      const label=make('label','rq-wiper-field',name),select=make('select');
      select.id=id;label.htmlFor=id;label.append(select);fields.append(label);return select;
    }
    function fill(select,placeholder,values){
      const old=select.value;
      select.replaceChildren(...[['',placeholder],...values].map(([value,label])=>{
        const option=make('option','',label);option.value=value;return option;
      }));
      if([...select.options].some(o=>o.value===old))select.value=old;
    }
    const brand=field('Marca','rq-wiper-brand'),model=field('Modelo / geração','rq-wiper-model'),year=field('Ano do veículo','rq-wiper-year'),month=field('Mês (opcional)','rq-wiper-month');
    fill(brand,'Selecionar marca',finder.brands.map(b=>[b,b]));
    fill(model,'Selecionar modelo',[]);
    const currentYear=Math.max(finder.latest,new Date().getFullYear());
    fill(year,'Selecionar ano',[['all','Todos os períodos'],...Array.from({length:currentYear-finder.earliest+1},(_,i)=>[String(currentYear-i),String(currentYear-i)])]);
    fill(month,'Qualquer mês',Array.from({length:12},(_,i)=>[String(i+1),new Intl.DateTimeFormat('pt-PT',{month:'long'}).format(new Date(2000,i,1))]));
    const coverage=make('p','rq-wiper-coverage',finder.available?'Catálogo de aplicações: datas explícitas até '+finder.latest+'. Confirma sempre a geração e a fixação.':'A tabela de aplicações não está disponível nesta versão.');
    const result=make('section','rq-wiper-results');
    result.setAttribute('aria-live','polite');
    const manual=make('details','rq-wiper-manual');
    manual.append(make('summary','','Pesquisar por medida'));
    const manualInfo=make('p','rq-wiper-muted','Alternativa quando o modelo ou ano não consta da tabela. Mede a escova existente e confirma o engate; esta pesquisa não confirma a compatibilidade com o veículo.');
    const manualFields=make('div','rq-wiper-fields');
    const positionLabel=make('label','rq-wiper-field','Posição'),position=make('select');
    positionLabel.append(position);fill(position,'Selecionar posição',[['driver','Condutor'],['passenger','Passageiro'],['rear','Traseira']]);position.value='driver';
    const lengthLabel=make('label','rq-wiper-field','Comprimento (cm)'),length=make('select');
    lengthLabel.append(length);manualFields.append(positionLabel,lengthLabel);
    const manualResults=make('div','rq-wiper-manual-results');
    manual.append(manualInfo,manualFields,manualResults);
    content.append(fields,coverage,result,manual);
    dialog.append(header,content);document.body.append(dialog);

    function showOption(option,parent){
      const card=make('button','rq-wiper-option');card.type='button';
      const copy=make('span','rq-wiper-option-copy');
      copy.append(make('strong','',option.line+' · '+option.length+' cm'),make('span','rq-wiper-ref',option.ref));
      const price=make('span','rq-wiper-price','PVP a consultar…');
      copy.append(price);card.append(copy,make('span','rq-wiper-chevron','›'));
      card.setAttribute('aria-label',option.line+' '+option.length+' cm, referência '+option.ref+', abrir ficha');
      card.onclick=()=>{
        dialog.close();
        actions.openProduct(option.ref,card,{
          onReturn:()=>{if(!dialog.open){dialog.showModal();card.focus({preventScroll:true});}},
          onHome:()=>{if(dialog.open)dialog.close();actions.home?.();}
        });
      };
      parent.append(card);
      actions.price?.(price,option.ref);
    }
    function showPosition(row,key,label){
      const group=make('section','rq-wiper-position'),n=row[key];
      const heading=make('div','rq-wiper-position-heading');
      heading.append(make('h4','',label),make('strong','',n==null?'—':n+' cm'));
      group.append(heading);
      if(n==null){group.append(make('p','rq-wiper-muted',key==='rear'&&row.rearPrinted==='-'?'Sem medida traseira indicada (— na tabela).':'Sem medida documentada.'));return group;}
      if(key==='rear')group.append(make('p','rq-wiper-muted','O catálogo de aplicações recomenda escova traseira metálica. As opções flexíveis são alternativas por medida: confirma a fixação.'));
      const opts=finder.options(key,n);
      if(!opts.length)group.append(make('p','rq-wiper-muted','Sem referência desta posição e medida nas gamas consultadas.'));
      opts.forEach(o=>showOption(o,group));
      return group;
    }
    function display(row){
      const card=make('article','rq-wiper-application');
      const heading=make('h3','',row.brand+' · '+row.model);
      const dates=make('p','rq-wiper-dates',finder.period(row));
      const origin=make('p','rq-wiper-muted',row.origin===1?'Original flexível (legenda do catálogo).':row.origin===2?'Original metálica; o catálogo prevê escovas dianteiras metálicas ou flexíveis.':'Tipo original não confirmado.');
      const positions=make('div','rq-wiper-positions');
      positions.append(showPosition(row,'driver','Condutor'),showPosition(row,'passenger','Passageiro'),showPosition(row,'rear','Traseira'));
      const source=button('rq-wiper-source','Consultar catálogo de aplicações · pág. '+row.page,()=>{
        dialog.close();actions.openSource?.(row.page);
      });
      card.append(heading,dates,origin,positions,source);return card;
    }
    function render(){
      const selected=year.value,monthEnabled=selected&&selected!=='all'&&Number(selected)<=finder.latest;
      model.disabled=!brand.value;year.disabled=!model.value;month.disabled=!model.value||!monthEnabled;
      if(!monthEnabled)month.value='';
      result.replaceChildren();
      if(!finder.available){result.append(make('p','rq-wiper-muted','Usa a seleção por medida, se disponível.'));return;}
      if(!brand.value||!model.value||!selected){result.append(make('p','rq-wiper-muted','Seleciona a marca, o modelo e o ano para consultar as medidas.'));return;}
      if(selected!=='all'&&Number(selected)>finder.latest){
        result.append(make('div','rq-wiper-warning','Este ano não está confirmado na tabela Blinker. Não são indicadas referências como compatíveis.'));
        result.append(button('rq-wiper-source','Consultar períodos documentados',()=>{year.value='all';render();}));
        return;
      }
      const matches=finder.matches(brand.value,model.value,selected,month.value);
      if(!matches.length){
        result.append(make('div','rq-wiper-warning','Não existe aplicação documentada para esta seleção.'));
        result.append(button('rq-wiper-source','Consultar períodos documentados',()=>{year.value='all';render();}));
        return;
      }
      if(selected==='all')result.append(make('div','rq-wiper-warning','Períodos históricos do modelo. Não representam confirmação para um ano posterior ao catálogo.'));
      else if(matches.length>1)result.append(make('div','rq-wiper-warning','Há mais de uma aplicação neste ano. Confirma o mês, a versão e as medidas antes de escolher.'));
      result.append(make('p','rq-wiper-muted','Opções por comprimento exato: AeroFlex e AeroTech à frente; gama dedicada atrás. Confirma o adaptador antes de montar. As referências provêm do Auto Geral.'));
      // Insert before rendering prices so asynchronous tariff lookups see connected nodes.
      for(const row of matches)result.append(display(row));
    }
    function refreshLengths(){
      fill(length,'Selecionar medida',finder.lengths(position.value).map(n=>[String(n),n+' cm / '+n*10+' mm']));
      renderManual();
    }
    function renderManual(){
      manualResults.replaceChildren();
      const n=Number(length.value);
      if(!n)return;
      const opts=finder.options(position.value,n);
      if(!opts.length)manualResults.append(make('p','rq-wiper-muted','Sem referência desta posição e medida.'));
      opts.forEach(o=>showOption(o,manualResults));
    }
    brand.onchange=()=>{fill(model,'Selecionar modelo',finder.models(brand.value).map(m=>[m,m]));model.value='';year.value='';month.value='';render();};
    model.onchange=()=>{year.value='';month.value='';render();};
    year.onchange=render;month.onchange=render;position.onchange=()=>{length.value='';refreshLengths();};length.onchange=renderManual;
    refreshLengths();render();
    return {shortcut,update(scope,query,refFamily){
      const relevant=/escova|limpa[\s-]*(para[\s-]*)?(brisas|vidros)|aero\s*(flex|tech)|wiper|^0066/i.test(query||'')||refFamily==='006';
      shortcut.hidden=scope==='parafusos'||Boolean(scope&&scope!=='limpa-para-brisas'&&!relevant)||Boolean(query&&!relevant&&scope!=='limpa-para-brisas');
    }};
  }
  root.BlinkerWiperUI={mount};
})(window);
