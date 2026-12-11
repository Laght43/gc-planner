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
  globalThis.window={addEventListener:(type,f)=>windowHandlers[type]=f,scrollTo(){},navigator:{locks:{request:async(_name,_options,callback)=>callback()}}};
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
    const navigation=nodes['#app'].innerHTML.match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/)[1];
    for(const id of ['dashboard','account','presets','history'])assert.match(navigation,new RegExp(`href="#${id}"`));
    // Reference pages live in the settings menu, not in the main navigation.
    assert.doesNotMatch(navigation,/href="#(data|admin|sources)"/);
    const menu=nodes['#app'].innerHTML.match(/<details class="menu">([\s\S]*?)<\/details>/)[1];
    for(const id of ['sources','data','admin'])assert.match(menu,new RegExp(`href="#${id}"`));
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
    // First run: profile -> owned units -> levels -> targets. Nothing is stored before the last step.
    const wizardSubmit=async fields=>{
      globalThis.FormData=class{get(k){return fields[k]??null;}};
      for(const f of handlers.submit??[])await f({target:{id:'wizard-form',querySelector:()=>null},preventDefault(){}});
      globalThis.FormData=undefined;await tick();
    };
    assert.match(nodes['#modal'].innerHTML,/id="wizard-form"/);assert.match(nodes['#modal'].innerHTML,/step 1 of 4/);assert.doesNotMatch(nodes['#modal'].innerHTML,/name="dh"/);
    await wizardSubmit({name:'My Profile',wave:''});
    assert.match(nodes['#modal'].innerHTML,/step 2 of 4/);assert.match(nodes['#modal'].innerHTML,/data-pick="thor"/);assert.doesNotMatch(nodes['#modal'].innerHTML,/data-pick="(castle|town-archers|spring-water)"/);
    await click({action:'picker-confirm'});
    assert.match(nodes['#modal'].innerHTML,/step 3 of 4/);assert.match(nodes['#modal'].innerHTML,/name="level:castle"/);assert.match(nodes['#modal'].innerHTML,/name="level:town-archers"/);
    await click({action:'wizard-back'});assert.match(nodes['#modal'].innerHTML,/step 2 of 4/);
    await click({action:'picker-confirm'});
    await wizardSubmit({});
    assert.match(nodes['#modal'].innerHTML,/step 4 of 4/);
    // Without a wave and levels there is nothing to derive targets from.
    assert.match(nodes['#modal'].innerHTML,/value="account"\s+disabled/);
    assert.equal(storage.get('gc-planner:v1'),undefined);
    await wizardSubmit({goal:'later'});
    assert.equal(JSON.parse(storage.get('gc-planner:v1')).profile.name,'My Profile');
    assert.equal(nodes['#modal'].open,false);
    await click({action:'profile'});
    let form=nodes['#page-content'].innerHTML;
    assert.match(form,/data-account="level" data-id="castle"/);assert.match(form,/data-account="level" data-id="town-archers"/);assert.match(form,/data-account="wave"/);
    assert.match(nodes['#app'].innerHTML,/href="#account"[^>]*aria-current="page"/);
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
      assert.match(nodes['#modal'].innerHTML,new RegExp(`data-pick="${unitId}"`));
      await click({pick:unitId});await click({action:'picker-confirm'});
    };
    const editAccount=async fields=>{
      for(const [key,value] of fields){const [account,id]=key.split(':');for(const f of handlers.change??[])await f({target:{dataset:{account,id},value}});}
      await tick();
    };
    await addUnit('thor');
    await addUnit('archer');
    await addUnit('worm');
    for(const id of ['white-mage','necromancer','mirror','shield-castle','fire-castle-base','tree','lightning-castle','dorothy'])await addUnit(id);
    editor=nodes['#page-content'].innerHTML;
    assert.match(editor,/<select data-field="unitId">/);assert.match(editor,/<select data-field="roleId">/);
    const thorRow=editor.split('<fieldset').find(s=>s.includes('<strong>Thor</strong>'));
    assert(thorRow);assert.doesNotMatch(thorRow,/data-field="promotionId"/);assert.match(thorRow,/data-field="roleId"/);
    await click({editorCategory:'tower'});
    assert.match(nodes['#page-content'].innerHTML,/<option value="death-worm-ii"/);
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
    form=nodes['#page-content'].innerHTML;
    // Units of the build are offered for the account; buildings and one-level treasures have nothing to record.
    assert.match(form,/In your build but not in the account: [^<]*Thor[^<]*Power Glove/);
    assert.doesNotMatch(form,/In your build but not in the account: [^<]*(Spring Water|Worthless Coin)/);
    await click({action:'account-add-build'});
    form=nodes['#page-content'].innerHTML;
    assert.match(form,/<select data-account="promotion" data-id="archer"/);assert.match(form,/<select data-account="promotion" data-id="worm"/);
    assert.doesNotMatch(form,/data-account="promotion" data-id="(thor|castle|town-archers|edward)"/);
    assert.doesNotMatch(form,/data-id="(worthless-coin|spring-water)"/);
    assert.match(form,/data-account="level" data-id="power-glove"/);
    await editAccount([['name','My Profile'],['wave','1000'],['level:dorothy','350'],['promotion:dorothy','poison-dorothy'],['level:power-glove','10'],['level:worm','100'],['promotion:worm','death-worm-ii'],['level:white-mage','9999'],['promotion:white-mage','pure-wizard'],['level:necromancer','10000'],['level:mirror','99'],['level:shield-castle','99'],['level:fire-castle-base','99'],['level:tree','21'],['level:lightning-castle','10000'],['level:poison-castle-base','10000']]);
    form=nodes['#page-content'].innerHTML;
    assert.match(form,/data-live="row:power-glove"><span class="ready">Max level/);
    assert.match(form,/<option value="death-worm-ii" selected/);
    assert.equal(JSON.parse(storage.get('gc-planner:v1')).profile.promotions.worm,'death-worm-ii');
    assert.match(form,/data-account="level" data-id="white-mage" value="9999" min="0" max="10000"/);
    assert.match(form,/data-account="promotion" data-id="white-mage"/);
    for(const id of ['necromancer','mirror','shield-castle','fire-castle-base','tree'])assert.match(form,new RegExp(`data-live="row:${id}"><span class="ready">Max level`));
    assert.match(form,/data-account="level" data-id="lightning-castle" value="10000"/);
    // A unit outside the build can be recorded as well.
    assert.match(form,/data-live="row:poison-castle-base">not in the build/);
    // An out-of-range level is rejected and the saved value stays.
    await editAccount([['level:mirror','100']]);
    assert.equal(JSON.parse(storage.get('gc-planner:v1')).profile.levels.mirror,99);
    await click({action:'account-step',id:'worm',step:'10'});
    assert.equal(JSON.parse(storage.get('gc-planner:v1')).profile.levels.worm,110);
    await click({action:'account-step',id:'worm',step:'-10'});
    // The picker adds units that are not part of any build.
    await click({action:'account-add'});
    assert.match(nodes['#modal'].innerHTML,/data-pick="ice-mage"/);assert.doesNotMatch(nodes['#modal'].innerHTML,/data-pick="(thor|castle|spring-water)"/);
    await click({pick:'ice-mage'});await click({action:'picker-confirm'});
    assert.equal(JSON.parse(storage.get('gc-planner:v1')).profile.levels['ice-mage'],null);
    assert.match(nodes['#page-content'].innerHTML,/data-account="level" data-id="ice-mage" value=""/);
    await click({action:'account-remove',id:'ice-mage'});
    assert.equal(Object.hasOwn(JSON.parse(storage.get('gc-planner:v1')).profile.levels,'ice-mage'),false);
    await click({action:'level',id:'white-mage'});
    assert.match(nodes['#modal'].innerHTML,/name="promotion"/);
    globalThis.FormData=class{get(k){return k==='level'?'10000':k==='promotion'?'pure-wizard':null;}};
    for(const f of handlers.submit??[])await f({target:{id:'level-form',dataset:{id:'white-mage'},querySelector:()=>null},preventDefault(){}});
    globalThis.FormData=realFormData;
    await route('dashboard');await route('account');
    assert.match(nodes['#page-content'].innerHTML,/data-account="level" data-id="white-mage" value="10000"/);
    assert.match(nodes['#page-content'].innerHTML,/data-live="row:white-mage"><span class="ready">Max level/);
    const cappedSave=JSON.parse(storage.get('gc-planner:v1'));
    assert.equal(cappedSave.profile.levels['white-mage'],10000);
    assert.equal(cappedSave.profile.levels.necromancer,10000);
    assert.equal(cappedSave.profile.levels.mirror,99);
    assert.equal(cappedSave.profile.promotions['white-mage'],'pure-wizard');

    await click({action:'close-modal'});
    // The old equipment page link lands on the account, where gear is shown and edited.
    await route('equipment');
    assert.equal(globalThis.location.hash,'account');
    await route('account');
    assert.doesNotMatch(nodes['#app'].innerHTML,/href="#equipment"/);
    assert.match(nodes['#page-content'].innerHTML,/class="gear-summary gear-empty" data-action="open-equipment" data-id="town-archers"/);
    assert.match(nodes['#page-content'].innerHTML,/class="gear-summary gear-empty" data-action="open-equipment" data-id="archer"/);
    await click({action:'open-equipment',id:'town-archers'});
    assert.equal(nodes['#modal'].open,true);
    assert.match(nodes['#modal'].innerHTML,/Town Archers: equipment/);
    assert.match(nodes['#modal'].innerHTML,/name="unlocked"/);
    await click({action:'close-modal'});
    assert.equal(nodes['#modal'].open,false);
    // Edit Archer using the real app handlers and persist both slots.
    await click({action:'open-equipment',id:'archer'});
    await click({action:'equipment-add-item',slot:'weapon'});
    let equipmentHtml=nodes['#modal'].innerHTML;
    assert.doesNotMatch(equipmentHtml,/name="(?:weapon|accessory):type"/);
    assert.match(equipmentHtml,/name="weapon:rarity"/);
    assert.match(equipmentHtml,/name="weapon:level" type="number" min="0" max="100" step="1" value=""/);
    assert.doesNotMatch(equipmentHtml,/name="unlocked"/);
    const equipmentFields=new Map([['weapon:rarity','S'],['weapon:level','100']]);
    nodes['#equipment-form']={};
    globalThis.FormData=class{get(k){return equipmentFields.get(k)??null;}};
    await click({action:'equipment-add-line',slot:'weapon'});
    equipmentFields.set('weapon:stat:0','critical-chance');equipmentFields.set('weapon:value:0','7.5');
    await click({action:'equipment-add-line',slot:'weapon'});
    equipmentFields.set('weapon:stat:1','cooldown-percent');equipmentFields.set('weapon:value:1','5.5');
    await click({action:'equipment-add-item',slot:'accessory'});
    assert.doesNotMatch(nodes['#modal'].innerHTML,/name="(?:weapon|accessory):type"/);
    assert.doesNotMatch(nodes['#modal'].innerHTML,/value="jewelry"/);
    equipmentFields.set('accessory:rarity','B');equipmentFields.set('accessory:level','0');
    await click({action:'equipment-add-line',slot:'accessory'});
    equipmentFields.set('accessory:stat:0','damage-flat');equipmentFields.set('accessory:value:0','100');
    for(const f of handlers.change??[])await f({target:{hasAttribute:key=>key==='data-equipment-refresh'}});
    assert.match(nodes['#modal'].innerHTML,/name="accessory:value:0" type="number" min="1" max="1000000000" step="1" value="100"/);
    // Translation keeps the unsaved numeric values and stable IDs.
    await click({lang:'uk'});
    assert.match(nodes['#modal'].innerHTML,/Archer: спорядження/);
    assert.match(nodes['#modal'].innerHTML,/value="7.5"/);
    await click({lang:'en'});
    for(const f of handlers.submit??[])await f({target:{id:'equipment-form'},preventDefault(){}});
    await tick();
    assert.equal(nodes['#modal'].open,false);
    assert.match(nodes['#page-content'].innerHTML,/<b class="rarity rarity-S">S<\/b>Weapon · lvl 100/);
    assert.match(nodes['#page-content'].innerHTML,/<b class="rarity rarity-B">B<\/b>Accessory · lvl 0/);
    let gearSave=JSON.parse(storage.get('gc-planner:v1'));
    assert.equal(Object.hasOwn(gearSave.profile.equipment.archer.weapon,'type'),false);
    assert.equal(gearSave.profile.equipment.archer.weapon.level,100);
    assert.equal(gearSave.profile.equipment.archer.accessory.level,0);
    assert.equal(Object.hasOwn(gearSave.profile.equipment.archer.accessory,'type'),false);
    assert.deepEqual(gearSave.profile.equipment.archer.weapon.lines,[{statId:'critical-chance',value:7.5},{statId:'cooldown-percent',value:5.5}]);
    assert.equal(gearSave.profile.equipment.archer.accessory.lines[0].value,100);
    // An invalid downgrade must not replace the saved equipment or drop lines.
    await click({action:'open-equipment',id:'archer'});
    equipmentFields.set('weapon:rarity','B');
    for(const f of handlers.submit??[])await f({target:{id:'equipment-form'},preventDefault(){}});
    await tick();
    assert.match(nodes['#modal'].innerHTML,/Invalid equipment/);
    gearSave=JSON.parse(storage.get('gc-planner:v1'));
    assert.equal(gearSave.profile.equipment.archer.weapon.rarity,'S');
    delete nodes['#equipment-form'];globalThis.FormData=realFormData;
    await click({action:'equipment-discard'});
    assert.equal(nodes['#modal'].open,false);
    await click({action:'open-equipment',id:'archer'});
    // U keeps a separate unique property, not a fourth normal bonus.
    nodes['#equipment-form']={};globalThis.FormData=class{get(k){return equipmentFields.get(k)??null;}};
    equipmentFields.set('weapon:rarity','U');
    for(const f of handlers.change??[])await f({target:{hasAttribute:key=>key==='data-equipment-refresh'}});
    assert.match(nodes['#modal'].innerHTML,/name="weapon:unique-stat"/);
    assert.match(nodes['#modal'].innerHTML,/value="u-thunder-hammer-percent"/);
    assert.match(nodes['#modal'].innerHTML,/value="u-thunder-hammer-count"/);
    equipmentFields.set('weapon:unique-stat','u-thor-targets-air');
    for(const f of handlers.change??[])await f({target:{hasAttribute:key=>key==='data-equipment-refresh'}});
    assert.match(nodes['#modal'].innerHTML,/Fixed effect/);
    assert.doesNotMatch(nodes['#modal'].innerHTML,/name="weapon:unique-value"/);
    for(const f of handlers.submit??[])await f({target:{id:'equipment-form'},preventDefault(){}});
    await tick();
    gearSave=JSON.parse(storage.get('gc-planner:v1'));
    assert.deepEqual(gearSave.profile.equipment.archer.weapon.unique,{statId:'u-thor-targets-air',value:true});
    await click({action:'open-equipment',id:'archer'});
    equipmentFields.set('weapon:unique-stat','u-mp-steal');
    for(const f of handlers.change??[])await f({target:{hasAttribute:key=>key==='data-equipment-refresh'}});
    assert.match(nodes['#modal'].innerHTML,/name="weapon:unique-value" type="number" min="0.000001" max="1"/);
    equipmentFields.set('weapon:unique-value','1.01');
    for(const f of handlers.submit??[])await f({target:{id:'equipment-form'},preventDefault(){}});
    await tick();
    assert.match(nodes['#modal'].innerHTML,/Invalid equipment/);
    assert.equal(JSON.parse(storage.get('gc-planner:v1')).profile.equipment.archer.weapon.unique.value,true);
    equipmentFields.set('weapon:unique-value','0.7');
    await click({lang:'uk'});
    assert.match(nodes['#modal'].innerHTML,/Унікальна властивість/);
    assert.match(nodes['#modal'].innerHTML,/value="0.7"/);
    await click({lang:'en'});
    for(const f of handlers.submit??[])await f({target:{id:'equipment-form'},preventDefault(){}});
    await tick();
    assert.equal(JSON.parse(storage.get('gc-planner:v1')).profile.equipment.archer.weapon.unique.value,0.7);
    delete nodes['#equipment-form'];globalThis.FormData=realFormData;
    // Orbs use the same save flow, with level gating and unique ownership.
    await click({action:'open-equipment',id:'archer'});
    assert.match(nodes['#modal'].innerHTML,/name="orb:id"[^>]*disabled/);
    await editAccount([['level:archer','10000'],['level:thor','10000']]);
    await click({action:'close-modal'});
    await click({action:'open-equipment',id:'archer'});
    nodes['#equipment-form']={};
    globalThis.FormData=class{get(k){return equipmentFields.get(k)??null;}};
    equipmentFields.set('orb:id','power');
    for(const f of handlers.change??[])await f({target:{hasAttribute:key=>key==='data-equipment-refresh'}});
    assert.match(nodes['#modal'].innerHTML,/name="orb:value:damage"[^>]*min="10" max="20"/);
    equipmentFields.set('orb:value:damage','20.1');
    for(const f of handlers.submit??[])await f({target:{id:'equipment-form'},preventDefault(){}});
    assert.equal(JSON.parse(storage.get('gc-planner:v1')).profile.orbs,undefined);
    equipmentFields.set('orb:value:damage','15.5');
    for(const f of handlers.submit??[])await f({target:{id:'equipment-form'},preventDefault(){}});
    assert.equal(JSON.parse(storage.get('gc-planner:v1')).profile.orbs.inventory.power.values.damage,15.5);
    delete nodes['#equipment-form'];globalThis.FormData=realFormData;
    let levelError='';
    globalThis.FormData=class{get(k){return k==='level'?'9999':null;}};
    for(const f of handlers.submit??[])await f({target:{id:'level-form',dataset:{id:'archer'},querySelector:()=>({set textContent(v){levelError=v;}})},preventDefault(){}});
    globalThis.FormData=realFormData;
    assert.match(levelError,/10,000/);
    assert.equal(JSON.parse(storage.get('gc-planner:v1')).profile.levels.archer,10000);
    await click({action:'open-equipment',id:'thor'});
    assert.match(nodes['#modal'].innerHTML,/<option value="power"[^>]*disabled[^>]*>[^<]*Equipped by: Archer/);
    await click({action:'close-modal'});
    await route('dashboard');
    assert.match(nodes['#page-content'].innerHTML,/data-action="open-equipment" data-id="archer"/);
    for(const page of ['history','sources','data','admin']){await route(page);assert(nodes['#page-content'].innerHTML.length>100);if(page==='data'){assert.match(nodes['#app'].innerHTML,/href="#data"[^>]*aria-current="page"/);assert.match(nodes['#page-content'].innerHTML,/id="import-file"/);assert.match(nodes['#page-content'].innerHTML,/data-action="export"/);}}
    assert.match(nodes['#page-content'].innerHTML,/Catalog Reference Admin/);
    await click({adminAction:'section',section:'promotions'});
    assert.match(nodes['#page-content'].innerHTML,/<option value="worm"/);
    for(const f of handlers.change??[])await f({target:{id:'admin-hero',value:'worm'}});
    assert.match(nodes['#page-content'].innerHTML,/value="Death Worm II"/);
    await click({adminAction:'section',section:'units'});
    for(const f of handlers.input)f({target:{dataset:{adminPath:'units.2.name'},type:'text',value:'Custom Thor'}});
    await click({adminAction:'save'});
    const persisted=JSON.parse(storage.get('gc-planner:v1'));
    assert.equal(persisted.schemaVersion,2);assert.equal(persisted.catalog.units[2].name,'Custom Thor');
    assert.equal(Object.hasOwn(persisted.profile,'dh'),false);
    assert.equal(Object.hasOwn(persisted.catalog,'dhModes'),false);
    await route('dashboard');assert.match(nodes['#page-content'].innerHTML,/Custom Thor/);

    // An older save arriving from another tab must also export without global DH.
    persisted.profile.dh=0;
    persisted.catalog.units.find(u=>u.id==='white-mage').maxLevel=null;
    persisted.catalog.units.find(u=>u.id==='white-mage').currencyId='gold';
    persisted.catalog.units.find(u=>u.id==='mirror').maxLevel=null;
    persisted.catalog.dhModes=[{id:'0',name:'No DH',enabled:true}];
    storage.set('gc-planner:v1',JSON.stringify(persisted));
    windowHandlers.storage({key:'gc-planner:v1',newValue:JSON.stringify(persisted)});
    let download;
    document.createElement=()=>({click(){download=saved.fetch(this.href).then(r=>r.json());}});
    await click({action:'export'});
    const exported=await download;
    assert.equal(Object.hasOwn(exported.profile,'dh'),false);
    assert.equal(Object.hasOwn(exported.catalog,'dhModes'),false);
    assert.equal(exported.catalog.units.find(u=>u.id==='white-mage').maxLevel,10000);
    assert.equal(exported.catalog.units.find(u=>u.id==='mirror').maxLevel,99);
    // Restoring an older backup upgrades its catalog before showing progress.
    const oldBackup=structuredClone(exported);
    oldBackup.profile.name='Imported capped account';
    oldBackup.catalog.units.find(u=>u.id==='white-mage').maxLevel=null;
    oldBackup.catalog.units.find(u=>u.id==='white-mage').currencyId='gold';
    oldBackup.catalog.units.find(u=>u.id==='mirror').maxLevel=null;
    await route('data');nodes['#confirm-import']={};
    for(const f of handlers.change??[])await f({target:{id:'import-file',dataset:{},files:[{size:1000,text:async()=>JSON.stringify(oldBackup)}],value:'backup.json'}});
    assert.equal(typeof nodes['#confirm-import'].onclick,'function');
    await nodes['#confirm-import'].onclick();
    const imported=JSON.parse(storage.get('gc-planner:v1'));
    assert.equal(imported.profile.name,'Imported capped account');
    assert.equal(imported.catalog.units.find(u=>u.id==='white-mage').maxLevel,10000);
    assert.equal(imported.catalog.units.find(u=>u.id==='white-mage').currencyId,'crystals');
    assert.equal(imported.catalog.units.find(u=>u.id==='mirror').maxLevel,99);
    assert.equal(imported.profile.levels['white-mage'],10000);
    await route('account');
    assert.match(nodes['#page-content'].innerHTML,/data-account="level" data-id="white-mage" value="10000"/);
    assert.match(nodes['#page-content'].innerHTML,/data-live="row:mirror"><span class="ready">Max level/);
    // Replacing Dorothy with Slinger changes the build, while each hero keeps its saved account data.
    await click({action:'edit-active'});
    const deck=imported.customPresets.find(p=>p.id===imported.activePreset).variants.general;
    const dorothyIndex=deck.findIndex(e=>e.unitId==='dorothy');assert(dorothyIndex>=0);
    const replaceHero=async unitId=>{
      nodes['#preset-form']={reportValidity:()=>true,elements:{presetName:{value:'My Build'},presetVersion:{value:'1.0.0'},presetDescription:{value:''}},
        querySelectorAll:()=>[{dataset:{index:String(dorothyIndex)},querySelectorAll:()=>[{dataset:{field:'unitId'},value:unitId}]}]};
      await click({action:'save-preset'});delete nodes['#preset-form'];
    };
    await replaceHero('slinger');
    await route('dashboard');await route('account');
    let account=nodes['#page-content'].innerHTML;
    assert.match(account,/In your build but not in the account: [^<]*Slinger/);
    assert.match(account,/data-account="level" data-id="dorothy" value="350"/);
    assert.match(account,/data-account="level" data-id="castle"/);
    assert.match(account,/data-account="level" data-id="town-archers"/);
    await editAccount([['level:slinger','42'],['promotion:slinger','fire-slinger']]);
    const afterReplacement=JSON.parse(storage.get('gc-planner:v1'));
    assert.equal(afterReplacement.profile.levels.dorothy,350);
    assert.equal(afterReplacement.profile.promotions.dorothy,'poison-dorothy');
    assert.equal(afterReplacement.profile.levels.slinger,42);
    assert.equal(afterReplacement.profile.promotions.slinger,'fire-slinger');
    await click({action:'edit-active'});await replaceHero('dorothy');
    await route('account');
    account=nodes['#page-content'].innerHTML;
    assert.match(account,/data-account="level" data-id="dorothy" value="350"/);
    assert.match(account,/<option value="poison-dorothy" selected/);
    assert.doesNotMatch(account,/In your build but not in the account/);
    // Slinger stays recorded in the account although the build no longer uses it.
    assert.match(account,/data-live="row:slinger">not in the build/);
    assert.equal(JSON.parse(storage.get('gc-planner:v1')).profile.levels.slinger,42);


  } finally {timers.forEach(clearTimeout);globalThis.setTimeout=realSetTimeout;for(const key of globals)if(saved[key]===undefined)delete globalThis[key];else globalThis[key]=saved[key];}
});

test('startup cleans global DH from an existing browser save before exporting',async()=>{
  const keys=['document','window','location','localStorage','fetch'];
  const saved=Object.fromEntries(keys.map(k=>[k,globalThis[k]]));
  const {initialState}=await import('../dist/core.js');
  const catalog=JSON.parse(await readFile(new URL('../dist/data/catalog.json',import.meta.url),'utf8'));
  const state=initialState(catalog);
  for(const u of state.catalog.units.filter(u=>u.kind==='tower'))u.promotions=[];
  for(const u of state.catalog.units) {
    if(['hero','tower','castle-part','castle-base'].includes(u.kind)&&u.maxLevel!==null)u.maxLevel=null;
    if(u.kind==='hero')u.currencyId='gold';
  }
  state.profile.levels['white-mage']=10000;
  state.profile.levels.mirror=99;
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
  globalThis.window={addEventListener(){},scrollTo(){},navigator:{locks:{request:async(_name,_options,callback)=>callback()}}};
  globalThis.location={hash:'#data'};
  globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
  globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(`../dist/${url.replace('./','')}`,import.meta.url),'utf8'))});
  try {
    await import('../dist/app.js?legacy-dh-startup');
    for(let i=0;i<100&&!nodes.get('#page-content')?.innerHTML;i++)await new Promise(r=>setTimeout(r,10));
    const cleaned=JSON.parse(storage.get('gc-planner:v1'));
    assert.equal(Object.hasOwn(cleaned.profile,'dh'),false);
    assert(cleaned.catalog.units.find(u=>u.id==='worm').promotions.some(p=>p.id==='death-worm-ii'));
    assert.equal(cleaned.profile.promotions.worm,undefined);
    assert.equal(cleaned.catalog.units.find(u=>u.id==='white-mage').maxLevel,10000);
    assert.equal(cleaned.catalog.units.find(u=>u.id==='white-mage').currencyId,'crystals');
    assert.equal(cleaned.catalog.units.find(u=>u.id==='mirror').maxLevel,99);
    assert.equal(cleaned.profile.levels['white-mage'],10000);
    assert.equal(cleaned.profile.levels.mirror,99);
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
