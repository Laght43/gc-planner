// Template/event smoke test with a minimal DOM adapter. This is not browser/layout QA.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('app renders all routes; profile and preset use dependent promotion selects; admin changes reach planner',async()=>{
  const globals=['document','window','location','localStorage','fetch','confirm'];const saved=Object.fromEntries(globals.map(k=>[k,globalThis[k]]));
  const handlers={},windowHandlers={},storage=new Map(),timers=[];
  const realSetTimeout=globalThis.setTimeout;globalThis.setTimeout=(fn,ms,...args)=>{const id=realSetTimeout(fn,ms,...args);timers.push(id);return id;};
  const element=()=>({innerHTML:'',open:false,textContent:'',classList:{add(){},remove(){},toggle(){}},showModal(){this.open=true;},close(){this.open=false;}});
  const nodes=Object.fromEntries(['#app','#page-content','#modal','#toast'].map(k=>[k,element()]));
  globalThis.document={querySelector:s=>s==='#admin-form'?{reportValidity:()=>true}:nodes[s]??null,querySelectorAll:()=>[],addEventListener:(type,f)=>(handlers[type]??=[]).push(f)};
  globalThis.window={addEventListener:(type,f)=>windowHandlers[type]=f,scrollTo(){}};
  globalThis.location={hash:''};globalThis.confirm=()=>true;
  globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
  globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(`../dist/${url.replace('./','')}`,import.meta.url),'utf8'))});
  const tick=()=>new Promise(r=>setTimeout(r,10));
  const click=async dataset=>{const button={dataset};for(const f of handlers.click??[])f({target:{closest:s=>s.includes('data-admin-action')?(dataset.adminAction?button:null):dataset.adminAction?null:button},preventDefault(){}});await tick();};
  const route=async page=>{globalThis.location.hash=`#${page}`;windowHandlers.hashchange();await tick();};
  try{
    await import('../dist/app.js');
    for(let i=0;i<100&&!nodes['#page-content'].innerHTML;i++)await tick();
    assert.match(nodes['#page-content'].innerHTML,/Ваш замок/);assert.match(nodes['#app'].innerHTML,/#admin/);
    await click({action:'profile'});
    const form=nodes['#modal'].innerHTML;
    assert.match(form,/<select name="promotion:archer">/);assert.doesNotMatch(form,/name="promotion:(thor|castle|town-archers|edward)"/);
    assert.doesNotMatch(form,/<input[^>]*name="promotion:/);
    await click({action:'close-modal'});
    await click({action:'edit-active'});
    const editor=nodes['#page-content'].innerHTML;
    assert.match(editor,/<select data-field="unitId">/);assert.match(editor,/<select data-field="roleId">/);
    const thorRow=editor.split('<fieldset').find(s=>s.includes('<strong>Thor</strong>'));
    assert(thorRow);assert.doesNotMatch(thorRow,/data-field="promotionId"/);
    for(const page of ['history','sources','data','admin']){await route(page);assert(nodes['#page-content'].innerHTML.length>100);}
    assert.match(nodes['#page-content'].innerHTML,/Адмінпанель довідників/);
    for(const f of handlers.input)f({target:{dataset:{adminPath:'units.0.name'},type:'text',value:'Custom Town Archers'}});
    await click({adminAction:'save'});
    const persisted=JSON.parse(storage.get('gc-planner:v1'));
    assert.equal(persisted.schemaVersion,2);assert.equal(persisted.catalog.units[0].name,'Custom Town Archers');
    await route('dashboard');assert.match(nodes['#page-content'].innerHTML,/Custom Town Archers/);
  } finally {timers.forEach(clearTimeout);globalThis.setTimeout=realSetTimeout;for(const key of globals)if(saved[key]===undefined)delete globalThis[key];else globalThis[key]=saved[key];}
});
