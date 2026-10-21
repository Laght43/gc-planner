// Template/event smoke test with a minimal DOM adapter. This is not browser/layout QA.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('app renders all routes in English by default, switches to Ukrainian, and updates catalog/planner',async()=>{
  const globals=['document','window','location','localStorage','fetch','confirm'];const saved=Object.fromEntries(globals.map(k=>[k,globalThis[k]]));
  const handlers={},windowHandlers={},storage=new Map(),timers=[];
  const realSetTimeout=globalThis.setTimeout;globalThis.setTimeout=(fn,ms,...args)=>{const id=realSetTimeout(fn,ms,...args);timers.push(id);return id;};
  const element=()=>({innerHTML:'',open:false,textContent:'',classList:{add(){},remove(){},toggle(){}},showModal(){this.open=true;},close(){this.open=false;}});
  const nodes=Object.fromEntries(['#app','#page-content','#modal','#toast','.skip'].map(k=>[k,element()]));
  globalThis.document={documentElement:{lang:'en'},title:'',querySelector:s=>s==='#admin-form'?{reportValidity:()=>true}:nodes[s]??null,querySelectorAll:()=>[],addEventListener:(type,f)=>(handlers[type]??=[]).push(f)};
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
    // Default language is English
    assert.equal(globalThis.document.documentElement.lang,'en');
    assert.match(nodes['#page-content'].innerHTML,/Your castle\. Your next step\./);
    assert.match(nodes['#app'].innerHTML,/data-lang="en"[^>]*class="selected"/);
    assert.match(nodes['#app'].innerHTML,/#admin/);
    assert.match(nodes['#page-content'].innerHTML,/CASTLE LEVEL/);assert.match(nodes['#page-content'].innerHTML,/TOWN ARCHERS/);
    assert.doesNotMatch(nodes['#page-content'].innerHTML,/id="dh-select"/);

    // Switch language to Ukrainian and back to English
    await click({lang:'uk'});
    assert.equal(globalThis.document.documentElement.lang,'uk');
    assert.equal(storage.get('gc-planner:lang'),'uk');
    assert.match(nodes['#page-content'].innerHTML,/Ваш замок\. Ваш наступний крок\./);
    assert.match(nodes['#page-content'].innerHTML,/РІВЕНЬ ЗАМКУ/);

    await click({lang:'en'});
    assert.equal(globalThis.document.documentElement.lang,'en');
    assert.equal(storage.get('gc-planner:lang'),'en');
    assert.match(nodes['#page-content'].innerHTML,/Your castle\. Your next step\./);

    await click({action:'start'});
    const startForm=nodes['#modal'].innerHTML;
    assert.match(startForm,/id="start-form"/);assert.doesNotMatch(startForm,/name="level:/);assert.doesNotMatch(startForm,/name="promotion:/);assert.doesNotMatch(startForm,/name="dh"/);
    await click({action:'close-modal'});
    await click({action:'profile'});
    let form=nodes['#modal'].innerHTML;
    assert.match(form,/name="level:castle"/);assert.match(form,/name="level:town-archers"/);assert.doesNotMatch(form,/name="dh"/);
    await click({action:'close-modal'});
    await click({action:'edit-active'});
    let editor=nodes['#page-content'].innerHTML;
    assert.match(editor,/data-editor-category="hero"/);assert.match(editor,/data-editor-category="altar"/);
    assert.match(editor,/data-editor-category="castle-base"/);assert.match(editor,/data-editor-category="treasure-weapon"/);
    assert.doesNotMatch(editor,/data-editor-category="(army|castle)"/);assert.doesNotMatch(editor,/data-variant=/);
    const taRow=editor.split('<fieldset').find(s=>s.includes('<strong>Town Archers</strong>'));
    assert(taRow);assert.doesNotMatch(taRow,/data-field="roleId"/);assert.doesNotMatch(taRow,/data-field="unitId"/);assert.doesNotMatch(taRow,/data-action="remove-entry"/);
    const castleRow=editor.split('<fieldset').find(s=>s.includes('<strong>Castle</strong>'));
    assert(castleRow);assert.doesNotMatch(castleRow,/data-field="roleId"/);assert.doesNotMatch(castleRow,/data-field="unitId"/);assert.doesNotMatch(castleRow,/data-action="remove-entry"/);
    const realFormData=globalThis.FormData;
    const addUnit=async unitId=>{
      await click({action:'add-entry'});
      globalThis.FormData=class{get(k){return k==='unit'?unitId:null;}};
      for(const f of handlers.submit??[])f({target:{id:'entry-form',querySelector:()=>null},preventDefault(){}});
      globalThis.FormData=realFormData;
      await tick();
    };
    await addUnit('thor');
    await addUnit('archer');
    editor=nodes['#page-content'].innerHTML;
    assert.match(editor,/<select data-field="unitId">/);assert.match(editor,/<select data-field="roleId">/);
    const thorRow=editor.split('<fieldset').find(s=>s.includes('<strong>Thor</strong>'));
    assert(thorRow);assert.doesNotMatch(thorRow,/data-field="promotionId"/);assert.match(thorRow,/data-field="roleId"/);
    await click({editorCategory:'leader'});
    const leaderEditor=nodes['#page-content'].innerHTML;
    assert.match(leaderEditor,/<strong>Thor<\/strong>/);assert.doesNotMatch(leaderEditor,/<strong>Archer<\/strong>/);
    await click({editorCategory:'treasure-weapon'});
    await addUnit('cursed-knife');
    const weaponEditor=nodes['#page-content'].innerHTML;
    const weaponRow=weaponEditor.split('<fieldset').find(s=>s.includes('Cursed Knife'));
    assert(weaponRow);assert.doesNotMatch(weaponRow,/data-field="mode"/);assert.match(weaponRow,/data-field="value"/);
    await click({editorCategory:'building'});
    await addUnit('spring-water');
    const buildingEditor=nodes['#page-content'].innerHTML;
    const buildingRow=buildingEditor.split('<fieldset').find(s=>s.includes('Spring Water'));
    assert(buildingRow);assert.doesNotMatch(buildingRow,/data-field="mode"/);assert.doesNotMatch(buildingRow,/data-field="value"/);
    await click({editorCategory:'treasure'});
    await addUnit('worthless-coin');
    await addUnit('power-glove');
    nodes['#preset-form']={reportValidity:()=>true,elements:{presetName:{value:'My Build'},presetVersion:{value:'1.0.0'},presetDescription:{value:''}},querySelectorAll:()=>[]};
    await click({action:'save-preset'});
    delete nodes['#preset-form'];
    await route('dashboard');
    assert.doesNotMatch(nodes['#page-content'].innerHTML,/Spring Water|Worthless Coin|Power Glove|Cursed Knife/);
    await click({action:'profile'});
    form=nodes['#modal'].innerHTML;
    assert.match(form,/<select name="promotion:archer">/);assert.doesNotMatch(form,/name="promotion:(thor|castle|town-archers|edward)"/);
    assert.doesNotMatch(form,/name="level:(worthless-coin|spring-water)"/);
    assert.match(form,/name="level:power-glove"/);
    assert.doesNotMatch(form,/<input[^>]*name="promotion:/);
    globalThis.FormData=class{get(k){return k==='name'?'My Profile':k==='wave'?'1000':null;}*[Symbol.iterator](){yield['level:power-glove','10'];}};
    for(const f of handlers.submit??[])f({target:{id:'profile-form',querySelector:()=>null},preventDefault(){}});
    globalThis.FormData=realFormData;
    await tick();
    await click({action:'profile'});
    form=nodes['#modal'].innerHTML;
    assert.doesNotMatch(form,/name="level:power-glove"/);
    await click({action:'close-modal'});
    await route('equipment');
    assert.match(nodes['#page-content'].innerHTML,/<h1>Equipment<\/h1>/);
    assert.match(nodes['#page-content'].innerHTML,/name="unlocked"/); // TA is first in the active build.
    // Edit Archer using the real app handlers and persist both slots.
    for(const f of handlers.change??[])await f({target:{id:'equipment-unit',value:'archer'}});
    await click({action:'equipment-add-item',slot:'weapon'});
    let equipmentHtml=nodes['#page-content'].innerHTML;
    assert.match(equipmentHtml,/name="weapon:type"/);
    assert.match(equipmentHtml,/name="weapon:rarity"/);
    assert.match(equipmentHtml,/name="weapon:level" type="number" min="0" max="100" step="1" value=""/);
    assert.doesNotMatch(equipmentHtml,/name="unlocked"/);
    const equipmentFields=new Map([['weapon:type','bow'],['weapon:rarity','S'],['weapon:level','100']]);
    nodes['#equipment-form']={};
    globalThis.FormData=class{get(k){return equipmentFields.get(k)??null;}};
    await click({action:'equipment-add-line',slot:'weapon'});
    equipmentFields.set('weapon:stat:0','critical-chance');equipmentFields.set('weapon:value:0','7.5');
    await click({action:'equipment-add-line',slot:'weapon'});
    equipmentFields.set('weapon:stat:1','cooldown-percent');equipmentFields.set('weapon:value:1','5.5');
    await click({action:'equipment-add-item',slot:'accessory'});
    for(const type of ['ring','earring','necklace','bracelet'])assert.match(nodes['#page-content'].innerHTML,new RegExp(`value="${type}"`));
    assert.doesNotMatch(nodes['#page-content'].innerHTML,/value="jewelry"/);
    equipmentFields.set('accessory:type','bracelet');equipmentFields.set('accessory:rarity','B');equipmentFields.set('accessory:level','0');
    await click({action:'equipment-add-line',slot:'accessory'});
    equipmentFields.set('accessory:stat:0','damage-flat');equipmentFields.set('accessory:value:0','100');
    for(const f of handlers.change??[])await f({target:{hasAttribute:key=>key==='data-equipment-refresh'}});
    assert.match(nodes['#page-content'].innerHTML,/name="accessory:value:0" type="number" min="1" max="1000000000" step="1" value="100"/);
    // Translation keeps the unsaved numeric values and stable IDs.
    await click({lang:'uk'});
    assert.match(nodes['#page-content'].innerHTML,/<h1>Спорядження<\/h1>/);
    assert.match(nodes['#page-content'].innerHTML,/value="7.5"/);
    await click({lang:'en'});
    for(const f of handlers.submit??[])f({target:{id:'equipment-form'},preventDefault(){}});
    await tick();
    let gearSave=JSON.parse(storage.get('gc-planner:v1'));
    assert.equal(gearSave.profile.equipment.archer.weapon.type,'bow');
    assert.equal(gearSave.profile.equipment.archer.weapon.level,100);
    assert.equal(gearSave.profile.equipment.archer.accessory.level,0);
    assert.equal(gearSave.profile.equipment.archer.accessory.type,'bracelet');
    assert.deepEqual(gearSave.profile.equipment.archer.weapon.lines,[{statId:'critical-chance',value:7.5},{statId:'cooldown-percent',value:5.5}]);
    assert.equal(gearSave.profile.equipment.archer.accessory.lines[0].value,100);
    // An invalid downgrade must not replace the saved equipment or drop lines.
    equipmentFields.set('weapon:rarity','B');
    for(const f of handlers.submit??[])f({target:{id:'equipment-form'},preventDefault(){}});
    await tick();
    assert.match(nodes['#page-content'].innerHTML,/Invalid equipment/);
    gearSave=JSON.parse(storage.get('gc-planner:v1'));
    assert.equal(gearSave.profile.equipment.archer.weapon.rarity,'S');
    delete nodes['#equipment-form'];globalThis.FormData=realFormData;
    await click({action:'equipment-discard'});
    // U keeps a separate unique property, not a fourth normal bonus.
    nodes['#equipment-form']={};globalThis.FormData=class{get(k){return equipmentFields.get(k)??null;}};
    equipmentFields.set('weapon:rarity','U');
    for(const f of handlers.change??[])await f({target:{hasAttribute:key=>key==='data-equipment-refresh'}});
    assert.match(nodes['#page-content'].innerHTML,/name="weapon:unique-stat"/);
    assert.match(nodes['#page-content'].innerHTML,/value="u-thunder-hammer-percent"/);
    assert.match(nodes['#page-content'].innerHTML,/value="u-thunder-hammer-count"/);
    equipmentFields.set('weapon:unique-stat','u-thor-targets-air');
    for(const f of handlers.change??[])await f({target:{hasAttribute:key=>key==='data-equipment-refresh'}});
    assert.match(nodes['#page-content'].innerHTML,/Fixed effect/);
    assert.doesNotMatch(nodes['#page-content'].innerHTML,/name="weapon:unique-value"/);
    for(const f of handlers.submit??[])f({target:{id:'equipment-form'},preventDefault(){}});
    await tick();
    gearSave=JSON.parse(storage.get('gc-planner:v1'));
    assert.deepEqual(gearSave.profile.equipment.archer.weapon.unique,{statId:'u-thor-targets-air',value:true});
    equipmentFields.set('weapon:unique-stat','u-mp-steal');
    for(const f of handlers.change??[])await f({target:{hasAttribute:key=>key==='data-equipment-refresh'}});
    assert.match(nodes['#page-content'].innerHTML,/name="weapon:unique-value" type="number" min="0.000001" max="1"/);
    equipmentFields.set('weapon:unique-value','1.01');
    for(const f of handlers.submit??[])f({target:{id:'equipment-form'},preventDefault(){}});
    await tick();
    assert.match(nodes['#page-content'].innerHTML,/Invalid equipment/);
    assert.equal(JSON.parse(storage.get('gc-planner:v1')).profile.equipment.archer.weapon.unique.value,true);
    equipmentFields.set('weapon:unique-value','0.7');
    await click({lang:'uk'});
    assert.match(nodes['#page-content'].innerHTML,/Унікальна властивість/);
    assert.match(nodes['#page-content'].innerHTML,/value="0.7"/);
    await click({lang:'en'});
    for(const f of handlers.submit??[])f({target:{id:'equipment-form'},preventDefault(){}});
    await tick();
    assert.equal(JSON.parse(storage.get('gc-planner:v1')).profile.equipment.archer.weapon.unique.value,0.7);
    delete nodes['#equipment-form'];globalThis.FormData=realFormData;
    // Orbs use the same save flow, with level gating and unique ownership.
    assert.match(nodes['#page-content'].innerHTML,/name="orb:id"[^>]*disabled/);
    globalThis.FormData=class{get(k){return k==='name'?'My Profile':k==='wave'?'1000':null;}*[Symbol.iterator](){yield['level:archer','10000'];yield['level:thor','10000'];}};
    for(const f of handlers.submit??[])f({target:{id:'profile-form',querySelector:()=>null},preventDefault(){}});
    globalThis.FormData=realFormData;
    await route('dashboard');await route('equipment');
    for(const f of handlers.change??[])await f({target:{id:'equipment-unit',value:'archer'}});
    nodes['#equipment-form']={};
    globalThis.FormData=class{get(k){return equipmentFields.get(k)??null;}};
    equipmentFields.set('orb:id','power');
    for(const f of handlers.change??[])await f({target:{hasAttribute:key=>key==='data-equipment-refresh'}});
    assert.match(nodes['#page-content'].innerHTML,/name="orb:value:damage"[^>]*min="10" max="20"/);
    equipmentFields.set('orb:value:damage','20.1');
    for(const f of handlers.submit??[])f({target:{id:'equipment-form'},preventDefault(){}});
    assert.equal(JSON.parse(storage.get('gc-planner:v1')).profile.orbs,undefined);
    equipmentFields.set('orb:value:damage','15.5');
    for(const f of handlers.submit??[])f({target:{id:'equipment-form'},preventDefault(){}});
    assert.equal(JSON.parse(storage.get('gc-planner:v1')).profile.orbs.inventory.power.values.damage,15.5);
    delete nodes['#equipment-form'];globalThis.FormData=realFormData;
    let levelError='';
    globalThis.FormData=class{get(){return '9999';}};
    for(const f of handlers.submit??[])f({target:{id:'level-form',dataset:{id:'archer'},querySelector:()=>({set textContent(v){levelError=v;}})},preventDefault(){}});
    globalThis.FormData=realFormData;
    assert.match(levelError,/10,000/);
    assert.equal(JSON.parse(storage.get('gc-planner:v1')).profile.levels.archer,10000);
    for(const f of handlers.change??[])await f({target:{id:'equipment-unit',value:'thor'}});
    assert.match(nodes['#page-content'].innerHTML,/<option value="power"[^>]*disabled[^>]*>[^<]*Equipped by: Archer/);
    await route('dashboard');
    assert.match(nodes['#page-content'].innerHTML,/data-action="open-equipment" data-id="archer"/);
    for(const page of ['history','sources','data','admin']){await route(page);assert(nodes['#page-content'].innerHTML.length>100);}
    assert.match(nodes['#page-content'].innerHTML,/Catalog Reference Admin/);
    for(const f of handlers.input)f({target:{dataset:{adminPath:'units.2.name'},type:'text',value:'Custom Thor'}});
    await click({adminAction:'save'});
    const persisted=JSON.parse(storage.get('gc-planner:v1'));
    assert.equal(persisted.schemaVersion,2);assert.equal(persisted.catalog.units[2].name,'Custom Thor');
    assert.equal(Object.hasOwn(persisted.profile,'dh'),false);
    assert.equal(Object.hasOwn(persisted.catalog,'dhModes'),false);
    await route('dashboard');assert.match(nodes['#page-content'].innerHTML,/Custom Thor/);

    // An older save arriving from another tab must also export without global DH.
    persisted.profile.dh=0;
    persisted.catalog.dhModes=[{id:'0',name:'No DH',enabled:true}];
    windowHandlers.storage({key:'gc-planner:v1',newValue:JSON.stringify(persisted)});
    let download;
    document.createElement=()=>({click(){download=saved.fetch(this.href).then(r=>r.json());}});
    await click({action:'export'});
    const exported=await download;
    assert.equal(Object.hasOwn(exported.profile,'dh'),false);
    assert.equal(Object.hasOwn(exported.catalog,'dhModes'),false);
  } finally {timers.forEach(clearTimeout);globalThis.setTimeout=realSetTimeout;for(const key of globals)if(saved[key]===undefined)delete globalThis[key];else globalThis[key]=saved[key];}
});

test('startup cleans global DH from an existing browser save before exporting',async()=>{
  const keys=['document','window','location','localStorage','fetch'];
  const saved=Object.fromEntries(keys.map(k=>[k,globalThis[k]]));
  const {initialState}=await import('../dist/core.js');
  const catalog=JSON.parse(await readFile(new URL('../dist/data/catalog.json',import.meta.url),'utf8'));
  const state=initialState(catalog);
  state.profile.dh=4;
  state.profile.wave=10000;
  state.profile.levels['devil-horn']=2;
  state.catalog.dhModes=[{id:'0',name:'No DH',enabled:true}];
  const storage=new Map([['gc-planner:v1',JSON.stringify(state)]]);
  const handlers={},timers=[];
  const realSetTimeout=globalThis.setTimeout;
  globalThis.setTimeout=(fn,ms,...args)=>{const id=realSetTimeout(fn,ms,...args);timers.push(id);return id;};
  const nodes=new Map();
  let download;
  globalThis.document={documentElement:{lang:'en'},title:'',
    querySelector:s=>{if(!nodes.has(s))nodes.set(s,{innerHTML:'',textContent:'',classList:{add(){},remove(){}}});return nodes.get(s);},
    querySelectorAll:()=>[],addEventListener:(type,f)=>(handlers[type]??=[]).push(f),
    createElement:()=>({click(){download=saved.fetch(this.href).then(r=>r.json());}})};
  globalThis.window={addEventListener(){},scrollTo(){}};
  globalThis.location={hash:'#data'};
  globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
  globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(`../dist/${url.replace('./','')}`,import.meta.url),'utf8'))});
  try {
    await import('../dist/app.js?legacy-dh-startup');
    for(let i=0;i<100&&!nodes.get('#page-content')?.innerHTML;i++)await new Promise(r=>setTimeout(r,10));
    const cleaned=JSON.parse(storage.get('gc-planner:v1'));
    assert.equal(Object.hasOwn(cleaned.profile,'dh'),false);
    assert.equal(Object.hasOwn(cleaned.catalog,'dhModes'),false);
    const button={dataset:{action:'export'}};
    for(const handler of handlers.click)handler({target:{closest:s=>s.includes('data-admin-action')?null:button},preventDefault(){}});
    const exported=await download;
    assert.deepEqual(exported,cleaned);
    assert.equal(exported.profile.levels['devil-horn'],2);
  } finally {
    timers.forEach(clearTimeout);globalThis.setTimeout=realSetTimeout;
    for(const k of keys)if(saved[k]===undefined)delete globalThis[k];else globalThis[k]=saved[k];
  }
});
