import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateCatalog, supportsPromotion, supportsRole, supportsLevel, slotUsage, migrateV1 } from '../dist/catalog.js';
import { validatePreset, validateProfile, validateState, analyze, sortUpgrades, initialState, clone } from '../dist/core.js';
import { createAdmin } from '../dist/admin.js';
import { getLang, setLang, localizeCatalogData } from '../dist/i18n.js';
const catalog=JSON.parse(await readFile(new URL('../dist/data/catalog.json',import.meta.url),'utf8'));
const {presets}=JSON.parse(await readFile(new URL('../dist/data/presets.json',import.meta.url),'utf8'));
const entry=(unitId,promotionId=null)=>({unitId,name:unitId,promotionId,roleId:'dps',mode:'ratio',value:.05,priority:1,notes:''});
const samplePreset={id:'sample-preset',name:'Sample',version:'1.0.0',description:'',status:'custom',updated:'2026-10-20',sourceIds:[],changelog:[],variants:{general:[entry('archer','dark-lightning-archer'),entry('thor')]}};
const preset=rows=>({...clone(samplePreset),variants:{general:rows}});

test('catalog import accepts and removes the retired DH mode list',()=>{
  const legacy=clone(catalog);
  legacy.dhModes=[{id:'0',name:'No DH',enabled:true}];
  assert.equal(Object.hasOwn(validateCatalog(legacy),'dhModes'),false);
  assert.equal(Object.hasOwn(validateCatalog(clone(catalog)),'dhModes'),false);
});

test('catalog contains base heroes; mutually exclusive branches are nested',()=>{
  assert.equal(getLang(),'en');
  validateCatalog(catalog);
  assert.equal(presets.length,0);
  assert(!catalog.units.some(u=>u.id==='dark-lightning-archer'||u.id==='dark-bowmaster'));
  const archer=catalog.units.find(u=>u.id==='archer');
  assert(archer.promotions.some(p=>p.id==='dark-lightning-archer'));
  assert(archer.promotions.some(p=>p.id==='dark-bow-master'));
  for(const id of ['castle','town-archers','thor','edward'])assert.equal(supportsPromotion(catalog.units.find(u=>u.id===id)),false);
  for(const id of ['archer','zeus','thor','edward'])assert.equal(supportsRole(catalog.units.find(u=>u.id===id)),true);
  for(const id of ['castle','town-archers','barracks','spring-water','altar-of-healing','shield-castle','stone-castle-base','cursed-knife','devil-horn'])assert.equal(supportsRole(catalog.units.find(u=>u.id===id)),false);
  for(const id of ['archer','thor','barracks','altar-of-healing','shield-castle','cursed-knife','devil-horn'])assert.equal(supportsLevel(catalog.units.find(u=>u.id===id)),true);
  for(const id of ['spring-water','hero-guild','bar','tower-building','worthless-coin','black-pearl','sealed-soul','strange-chest','strange-key'])assert.equal(supportsLevel(catalog.units.find(u=>u.id===id)),false);
  const zeus=catalog.units.find(u=>u.id==='zeus');
  assert.deepEqual(zeus.promotions.map(p=>p.id),['zeus-left-i','zeus-left-ii','quick-charge-i','quick-charge-ii']);
  for(const u of catalog.units.filter(u=>u.kind==='altar'))assert.equal(u.maxLevel,11);
  for(const u of catalog.units.filter(u=>u.kind==='treasure-weapon'))assert.equal(u.maxLevel,10);
  assert.equal(catalog.units.find(u=>u.id==='devil-horn').maxLevel,5);
  assert.equal(catalog.units.find(u=>u.id==='power-glove').maxLevel,10);
  for(const id of ['worthless-coin','black-pearl','sealed-soul','strange-chest','strange-key'])assert.equal(catalog.units.find(u=>u.id===id).maxLevel,1);
  validateProfile({name:'dh',wave:100,dh:0,levels:{'devil-horn':5,'cursed-knife':10},promotions:{}},catalog);
  assert.throws(()=>validateProfile({name:'dh',wave:100,dh:0,levels:{'devil-horn':0},promotions:{}},catalog));
  assert.throws(()=>validateProfile({name:'dh',wave:100,dh:0,levels:{'devil-horn':6},promotions:{}},catalog));
  assert.throws(()=>validateProfile({name:'dh',wave:100,dh:0,levels:{'cursed-knife':11},promotions:{}},catalog));
});
test('duplicate base hero with two different promotions is rejected; foreign promotions are rejected',()=>{
  assert.throws(()=>validatePreset(preset([entry('archer','dark-lightning-archer'),entry('archer','dark-bow-master')]),catalog));
  assert.throws(()=>validatePreset(preset([entry('hunter','dark-lightning-archer')]),catalog));
  assert.throws(()=>validatePreset(preset([entry('thor','dark-lightning-archer')]),catalog));
  assert.throws(()=>validateProfile({name:'test',wave:10,dh:0,levels:{thor:1},promotions:{thor:'Thor'}},catalog));
});
test('slot capacity is enforced, partial rosters work, changing capacity is possible',()=>{
  assert.throws(()=>validatePreset(preset([entry('thor'),entry('edward')]),catalog),/Leaders/);
  assert.throws(()=>validatePreset(preset([entry('stone-castle-base'),entry('fire-castle-base')]),catalog),/Castle Base/);
  assert.throws(()=>validatePreset(preset([entry('shield-castle'),entry('lightning-castle'),entry('minigun-castle'),entry('cannon-castle')]),catalog),/Castle Parts/);
  validatePreset(preset([entry('shield-castle'),entry('lightning-castle'),entry('minigun-castle'),entry('stone-castle-base')]),catalog);
  assert.throws(()=>validatePreset(preset([entry('cursed-knife'),entry('thorn-bow')]),catalog),/Treasures \(Weapon\)/);
  assert.throws(()=>validatePreset(preset([entry('devil-horn'),entry('black-pearl'),entry('power-glove'),entry('sharp-arrow'),entry('worthless-coin')]),catalog),/Treasures \(Other\)/);
  validatePreset(preset([entry('cursed-knife'),entry('devil-horn'),entry('black-pearl'),entry('power-glove'),entry('sharp-arrow')]),catalog);
  const c=clone(catalog);c.categories.find(k=>k.id==='leader').slotLimit=2;
  validatePreset(preset([entry('thor'),entry('edward')]),c);
  const rows=Array.from({length:13},(_,i)=>entry(`new-hero-${i}`));
  c.units.push(...rows.map(r=>({...clone(c.units.find(u=>u.id==='zeus')),id:r.unitId,name:r.unitId,promotions:[]})));
  assert.throws(()=>validatePreset(preset(rows),c),/Heroes/);
  validatePreset(preset(rows.slice(0,2)),c);
  assert.equal(slotUsage(rows.slice(0,2),c).find(k=>k.id==='hero').used,2);
});
test('per-unit caps apply to profile and fixed targets; unreachable ratio is never recommended',()=>{
  const c=clone(catalog);c.units.find(u=>u.id==='shield-castle').maxLevel=99;
  assert.throws(()=>validateProfile({name:'x',wave:10000,dh:0,levels:{'shield-castle':100},promotions:{}},c));
  const fixed={...entry('shield-castle'),mode:'fixed',value:100};
  assert.throws(()=>validatePreset(preset([fixed]),c));
  const a=analyze(preset([entry('shield-castle')]),{wave:10000,dh:0,levels:{'shield-castle':50},promotions:{}},0,c);
  assert.equal(a.readiness,null);assert.equal(a.rows[0].targetAboveCap,true);assert.equal(sortUpgrades(a.rows).length,0);
});
test('promotion mismatch blocks readiness and recommendations; changing branch keeps base level',()=>{
  const p={name:'x',wave:10000,dh:0,levels:{archer:400},promotions:{archer:'dark-ranger'}};
  const a=analyze(preset([entry('archer','dark-lightning-archer')]),p,0,catalog);
  assert.equal(a.rows[0].current,400);assert.equal(a.rows[0].promotionMismatch,true);
  assert.equal(a.readiness,null);assert.deepEqual(sortUpgrades(a.rows),[]);
  p.promotions.archer='dark-lightning-archer';
  assert.equal(analyze(preset([entry('archer','dark-lightning-archer')]),p,0,catalog).readiness,80);
});
test('renaming labels preserves references; deleting referenced values blocks commit',()=>{
  const s=initialState(clone(catalog));s.customPresets=[clone(samplePreset)];s.activePreset=samplePreset.id;
  s.catalog.units.find(u=>u.id==='archer').name='Archer renamed';validateState(s,presets);
  assert.equal(analyze(preset([entry('archer')]),{wave:1,levels:{},promotions:{}},0,s.catalog).rows[0].name,'Archer renamed');
  s.catalog.units=s.catalog.units.filter(u=>u.id!=='archer');assert.throws(()=>validateState(s,presets),/missing|відсутній/);
  const c=clone(catalog);c.units.find(u=>u.id==='thor').promotions=[{id:'fake',name:'fake',enabled:true}];assert.throws(()=>validateCatalog(c));
});
test('snapshot embeds historical catalog independently of later edits',()=>{
  const s=initialState(clone(catalog));
  s.snapshots.push({id:'one',createdAt:'2026-10-20T00:00:00Z',label:'one',profile:clone(s.profile),preset:clone(samplePreset),catalog:clone(s.catalog)});
  s.catalog.units.find(u=>u.id==='archer').promotions.find(p=>p.id==='dark-lightning-archer').name='Renamed';validateState(s,presets);
  assert.equal(s.snapshots[0].catalog.units.find(u=>u.id==='archer').promotions.find(p=>p.id==='dark-lightning-archer').name,'Dark Lightning Archer');
});
test('migration preserves levels, resolves branch identity and reports conflicts; original object is untouched',()=>{
  const old={schemaVersion:1,updatedAt:null,activePreset:'legacy',profile:{name:'Old',wave:120000,dh:0,levels:{'dark-lightning-archer':3000,'dark-bowmaster':4000,thor:5000},promotions:{thor:'Thor'}},customPresets:[{...clone(samplePreset),id:'legacy',status:'custom',variants:{general:[{unitId:'dark-lightning-archer',name:'DLA',promotion:'Dark Lightning Archer',role:'DPS',mode:'ratio',value:.03,priority:1,notes:''},{unitId:'dark-bowmaster',name:'DBM',promotion:'Dark Bowmaster',role:'DPS',mode:'ratio',value:.04,priority:2,notes:''}]}}],snapshots:[]};
  const migrated=migrateV1(old,catalog);validateState(migrated,presets);
  assert.equal(migrated.profile.levels.archer,4000);assert.equal(migrated.profile.promotions.archer,'dark-lightning-archer');assert(!('thor' in migrated.profile.promotions));
  assert.equal(migrated.customPresets[0].variants.general.length,1);assert(migrated.migrationNotes.length>=2);
  assert.equal(old.schemaVersion,1);assert.equal(old.profile.levels['dark-lightning-archer'],3000);
});
test('admin edits are drafts, exportable, and cannot commit broken references',async()=>{
  const previousDocument=globalThis.document;
  globalThis.document={querySelectorAll:()=>[],querySelector:selector=>selector==='#admin-form'?{reportValidity:()=>true}:null};
  try{
    let current=clone(catalog),saved=0;
    const admin=createAdmin({getCatalog:()=>current,onSave:async next=>{validateState(initialState(next),presets);current=next;saved++;},escape:String,icon:()=>'',download:()=>{},toast:()=>{}});
    assert.match(admin.render(),/Catalog Reference Admin/);
    setLang('uk');
    admin.syncLang();
    assert.match(admin.render(),/Адмінпанель довідників/);
    setLang('en');
    admin.syncLang();
    admin.input({target:{dataset:{adminPath:'units.0.name'},type:'text',value:'My Town Archers'}});
    assert.equal(current.units[0].name,'Town Archers');assert(admin.hasChanges());
    await admin.click({dataset:{adminAction:'save'}});assert.equal(saved,1);assert.equal(current.units[0].name,'My Town Archers');assert(!admin.hasChanges());
    admin.input({target:{dataset:{adminPath:'units.2.kind'},type:'text',value:'missing-category'}});
    await assert.rejects(()=>admin.click({dataset:{adminAction:'save'}}));assert.equal(saved,1);assert.equal(current.units[2].kind,'leader');
  }finally{setLang('en');globalThis.document=previousDocument;}
});
test('catalog excludes standalone promotion duplicate (death-worm), keeps ice-sorceress hero and handles migration',()=>{
  assert.equal(catalog.units.some(u => u.id === 'death-worm'), false);
  assert.equal(catalog.units.some(u => u.id === 'ice-sorceress'), true);
  assert.equal(catalog.units.some(u => u.id === 'worm'), true);
  assert.equal(catalog.units.some(u => u.id === 'ice-mage'), true);
  assert.equal(catalog.units.filter(u => u.kind === 'tower').length, 11);
  assert.equal(catalog.units.filter(u => u.kind === 'hero').length, 43);
  assert.equal(catalog.units.length, 141);

  const oldWithDuplicates = {
    schemaVersion: 1,
    updatedAt: null,
    activePreset: null,
    profile: {
      name: 'Legacy Duplicates',
      wave: 50000,
      dh: 0,
      levels: { 'death-worm': 400, 'worm': 200, 'ice-sorcerer': 350 },
      promotions: {}
    },
    customPresets: [{
      id: 'custom-deck',
      name: 'Custom Deck',
      version: '1.0.0',
      description: '',
      status: 'custom',
      updated: '2026-10-21',
      sourceIds: [],
      changelog: [],
      variants: {
        general: [
          { unitId: 'death-worm', name: 'Death Worm', role: 'DPS', mode: 'fixed', value: 500, priority: 1, notes: '' },
          { unitId: 'ice-sorcerer', name: 'Ice Sorcerer', role: 'Support', mode: 'fixed', value: 300, priority: 2, notes: '' }
        ]
      }
    }],
    snapshots: []
  };

  const migrated = migrateV1(oldWithDuplicates, catalog);
  assert.equal(migrated.profile.levels.worm, 400);
  assert.equal('death-worm' in migrated.profile.levels, false);
  assert.equal(migrated.profile.levels['ice-sorceress'], 350);
  assert.equal('ice-sorcerer' in migrated.profile.levels, false);
  assert.equal(migrated.customPresets[0].variants.general[0].unitId, 'worm');
  assert.equal(migrated.customPresets[0].variants.general[1].unitId, 'ice-sorceress');
});

test('catalog localization switches between English and Ukrainian defaults while preserving custom edits',()=>{
  const c=clone(catalog);
  localizeCatalogData(c,'uk');
  assert.equal(c.categories.find(x=>x.id==='hero').name,'Герої');
  assert.equal(c.currencies.find(x=>x.id==='gold').name,'Золото');
  assert.match(c.units.find(u=>u.id==='thor').notes,/Лідер/);
  c.categories.find(x=>x.id==='hero').name='My Custom Heroes';
  localizeCatalogData(c,'en');
  assert.equal(c.categories.find(x=>x.id==='hero').name,'My Custom Heroes');
  assert.equal(c.categories.find(x=>x.id==='leader').name,'Leaders');
  assert.equal(c.currencies.find(x=>x.id==='gold').name,'Gold');
  assert.match(c.units.find(u=>u.id==='thor').notes,/Leader \(Lightning\)/);
});



test('tower promotions validate, block mismatched goals and preserve base identity through backups',()=>{
  const expected={
    'lightning-tower':['thunder-tower','thunder-tower-ii'],
    worm:['death-worm','death-worm-ii'],
    'flame-tower':['burning-tower','burning-tower-ii'],
    'frozen-tower':['frozen-tower-ii'],
    barracks:['offensive-barracks','defensive-barracks'],tree:['crystal-tree','golden-tree']
  };
  for(const [id,ids] of Object.entries(expected)) {
    const u=catalog.units.find(u=>u.id===id);
    assert.equal(supportsPromotion(u),true);assert.deepEqual(u.promotions.map(p=>p.id),ids);
    for(const promotion of ids)validateProfile({name:'Tower',wave:1000,levels:{[id]:Math.min(100,u.maxLevel??100)},promotions:{[id]:promotion}},catalog);
  }
  for(const id of ['cannon','turret','mirror','trophy'])assert.equal(supportsPromotion(catalog.units.find(u=>u.id===id)),false);
  const goal=preset([entry('worm','death-worm-ii')]);
  const p={name:'Tower',wave:1000,levels:{worm:100},promotions:{worm:'death-worm'}};
  assert.equal(analyze(goal,p,null,catalog).rows[0].promotionMismatch,true);
  assert.equal(analyze(goal,p,null,catalog).readiness,null);
  p.promotions.worm='death-worm-ii';validateProfile(p,catalog);
  assert.equal(analyze(goal,p,null,catalog).rows[0].current,100);
  assert.equal(analyze(goal,p,null,catalog).rows[0].promotionMismatch,false);
  assert.throws(()=>validatePreset(preset([entry('worm','golden-tree')]),catalog));
  assert.throws(()=>validatePreset(preset([entry('worm','death-worm'),entry('worm','death-worm-ii')]),catalog));
  const state=initialState(clone(catalog));state.profile=p;state.customPresets=[goal];
  assert.equal(validateState(JSON.parse(JSON.stringify(state))).profile.promotions.worm,'death-worm-ii');
});


test('v1 migration preserves a named exterior-tower promotion and its level',()=>{
  const old={schemaVersion:1,updatedAt:null,activePreset:null,profile:{name:'Old towers',wave:1000,levels:{worm:100},promotions:{worm:'Death Worm II'}},customPresets:[],snapshots:[]};
  const migrated=migrateV1(old,catalog);validateState(migrated);
  assert.equal(migrated.profile.levels.worm,100);
  assert.equal(migrated.profile.promotions.worm,'death-worm-ii');
  assert.equal(old.profile.promotions.worm,'Death Worm II');
});


test('verified endgame caps and crystal upgrade currency apply without capping attack segments',()=>{
  const heroes=['white-mage','necromancer','military-band-f','military-band-m','priest','smith','orc-band','defender','alchemist','chrono','stone'];
  const ninetyNine=['mirror','shield-castle','gold-castle','stone-castle-base','fire-castle-base','lightning-castle-base','frozen-castle-base'];
  for(const id of [...heroes,...ninetyNine,'tree','trophy']) {
    const u=catalog.units.find(u=>u.id===id),cap=heroes.includes(id)?10000:ninetyNine.includes(id)?99:21;
    assert.equal(u.maxLevel,cap);
    if(heroes.includes(id))assert.equal(u.currencyId,'crystals');
    validateProfile({name:'Caps',wave:20000,levels:{[id]:cap},promotions:{}},catalog);
    assert.throws(()=>validateProfile({name:'Caps',wave:20000,levels:{[id]:cap+1},promotions:{}},catalog));
    assert.throws(()=>validatePreset(preset([{...entry(id),mode:'fixed',value:cap+1}]),catalog));
  }
  for(const id of ['lightning-castle','cannon-castle','minigun-castle','poison-castle','ballista','frozen-castle','poison-castle-base','archer','thor','castle','town-archers']) {
    const u=catalog.units.find(u=>u.id===id);assert.equal(u.maxLevel,null);
    validateProfile({name:'Uncapped',wave:20000,levels:{[id]:10001},promotions:{}},catalog);
  }
});
