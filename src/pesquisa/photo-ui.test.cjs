const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

class Element {
  constructor(tag='div') {this.tagName=tag;this.children=[];this.nodes=new Map();this.hidden=false;this.open=false;this.value='';this.scrollTop=0;this.listeners={};this.classList={add(){},remove(){}};}
  querySelector(selector){if(!this.nodes.has(selector))this.nodes.set(selector,new Element());return this.nodes.get(selector);}
  append(...children){this.children.push(...children);}
  prepend(...children){this.children.unshift(...children);}
  replaceChildren(...children){this.children=children;}
  get lastElementChild(){return this.children.at(-1);}
  setAttribute(){}
  removeAttribute(name){delete this[name];}
  addEventListener(name,fn){this.listeners[name]=fn;}
  click(){this.onclick?.();this.listeners.click?.();}
  showModal(){this.open=true;}
  close(){this.open=false;}
}
test('photo analysis returns to the same results, or to the main page, without a new upload',async()=>{
  const document=new Element('document');document.body=new Element('body');
  let dialog, nav, mainVisits=0, selectedRef, searched;
  document.createElement=tag=>{
    if(tag==='dialog')return dialog=new Element(tag);
    if(tag==='canvas')return {width:0,height:0,getContext:()=>({drawImage(){}}),toDataURL:()=> 'data:image/jpeg;base64,abc'};
    return new Element(tag);
  };
  document.querySelector('.brand-home').onclick=()=>mainVisits++;
  const api={queries:()=>[{term:'cruz sistema abc',kind:'possible',domain:'pneumatic'}],
    lookup:()=>[{term:'cruz sistema abc',kind:'possible',domain:'pneumatic',count:1,entries:[{ref:'016851301',name:'CRUZ SISTEMA ABC REGULAR',sources:[{name:'Veículos Industriais',page:26}]}]}],
    illustrate:()=>false,open(ref,callbacks){selectedRef=ref;nav=callbacks;return true;},search(term){searched=term;}};
  const context={document,window:{BlinkerPhotoCatalogue:api},navigator:{onLine:true},Image:class {constructor(){this.naturalWidth=100;this.naturalHeight=100;}async decode(){}},
    URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},AbortController,Event,fetch:async()=>({ok:true,json:async()=>({identification:'União pneumática em cruz',queries:[]})})};
  // Keep the mock input and preview selector identities consistent.
  document.getElementById=id=>document.querySelector('#'+id);
  vm.runInNewContext(fs.readFileSync(__dirname+'/photo-search.js','utf8'),context);
  document.querySelector('.rq-photo').click();
  assert.equal(dialog.open,true);
  const file=dialog.querySelector('input[type=file]');
  file.files=[{size:2000}];await file.onchange();
  await dialog.querySelector('[data-analyze]').onclick();
  assert.equal(dialog.querySelector('[data-analysis]').hidden,false);
  const card=dialog.querySelector('[data-candidates]').children[0].children[1];
  dialog.querySelector('.photo-content').scrollTop=123;
  card.onclick();
  assert.equal(selectedRef,'016851301');assert.equal(dialog.open,false);
  assert.equal(typeof nav.onReturn,'function');
  nav.onReturn();
  assert.equal(dialog.open,true);assert.equal(dialog.querySelector('.photo-content').scrollTop,123);
  assert.equal(dialog.querySelector('[data-analysis]').hidden,false);
  assert.equal(dialog.querySelector('[data-candidates]').children[0].children[1],card);
  card.onclick();nav.onHome();
  assert.equal(dialog.open,false);assert.equal(mainVisits,1);
  assert.equal(dialog.querySelector('[data-analysis]').hidden,true);
  document.querySelector('.rq-photo').click();
  file.files=[{size:2000}];await file.onchange();await dialog.querySelector('[data-analyze]').onclick();
  dialog.querySelector('[data-search]').click();
  assert.equal(searched,'cruz sistema abc');assert.equal(dialog.open,false);
  const strip=document.querySelector('.rq-area').children[0];assert.equal(strip.hidden,false);
  strip.querySelector('[data-return-photo]').click();assert.equal(dialog.open,true);
  dialog.querySelector('[data-home]').click();assert.equal(mainVisits,2);assert.equal(strip.hidden,true);
});
