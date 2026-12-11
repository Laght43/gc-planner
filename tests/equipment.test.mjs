import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initialState, newProfile, validateProfile, validateState, clone } from '../dist/core.js';
import { createEquipmentEditor } from '../dist/equipment-ui.js';
import { EQUIPMENT_STATS, EQUIPMENT_SOURCE, UNIQUE_PROPERTIES, U_PROPERTY_SOURCE, LINE_LIMITS, validateEquipment, allowedStats, supportsEquipment, migrateEquipmentState } from '../dist/equipment.js';
const catalog = JSON.parse(await readFile(new URL('../dist/data/catalog.json', import.meta.url), 'utf8'));
const line = (statId = 'damage-percent', value = 20) => ({ statId, value });
const item = (rarity = 'B', lines = [line()], type = 'sword') => ({ rarity, type, lines });
const gear = (weapon = item(), accessory = null, unlocked = false) => ({ unlocked, weapon, accessory });
const validate = loadout => validateEquipment({ archer: loadout }, catalog);

test('both item slots accept integer levels 0–100, preserving unknown legacy levels', () => {
  for (const rarity of ['B','A','S','L','E','U']) {
    for (const level of [0, 1, 50, 100, null, undefined]) {
      validate(gear({...item(rarity, []), level}, {...item(rarity, [], 'jewelry'), level}));
    }
  }
  for (const level of [-1, 101, 1.5, '50', '', false, NaN, Infinity]) {
    assert.throws(() => validate(gear({...item(), level})));
    assert.throws(() => validate(gear(null, {...item('S', [], 'jewelry'), level})));
  }
});

test('wiki stat registry has stable unique IDs, units, provenance and separate percent/flat damage', () => {
  assert.equal(new Set(EQUIPMENT_STATS.map(s => s.id)).size, EQUIPMENT_STATS.length);
  assert.equal(EQUIPMENT_STATS.length, 47);
  assert(EQUIPMENT_STATS.every(s => s.source === EQUIPMENT_SOURCE && s.en && s.uk && ['%', 'flat', 'seconds', 'count', 'level'].includes(s.unit)));
  assert.equal(LINE_LIMITS.U, 4);
  assert.equal(EQUIPMENT_STATS.find(s => s.id === 'damage-flat').unit, 'flat');
});
test('rarity limits and legendary/epic line allocations follow documented B–E rules', () => {
  for (const rarity of ['B','A','S','L']) {
    validate(gear(item(rarity, Array.from({length: LINE_LIMITS[rarity]}, () => line()))));
    assert.throws(() => validate(gear(item(rarity, Array.from({length: LINE_LIMITS[rarity]+1}, () => line())))));
  }
  validate(gear(item('E', [line(), line(), line('boss-damage', 50), line('item-quality', 25)])));
  assert.throws(() => validate(gear(item('E', [line(), line(), line(), line()]))));
  assert.throws(() => validate(gear(item('L', [line('boss-damage', 50), line('air-damage', 50)]))));
  assert.throws(() => validate(gear(item('E', [line('skill-damage', 1), line('item-quality', 25)]))));
  assert.throws(() => validate(gear(item('S', [line('boss-damage', 50)]))));
  assert.throws(() => validate(gear(item('L', [line('item-quality', 25)]))));
});
test('repeated normal lines, empty items and incomplete loadouts can be recorded', () => {
  validate(gear(item('S', [line(), line()]), item('B', [line('critical-chance', 7.5)], 'jewelry')));
  validate(gear(item('B', [])));
  validate(gear(null, null));
  for(const type of ['ring','earring','necklace','bracelet',null,'jewelry']) {
    const accessory={...item('S',[line()],type),level:50};
    validate(gear(null,accessory));
    assert.deepEqual(JSON.parse(JSON.stringify(accessory)),accessory);
  }
  for(const type of ['bow','amulet','unknown'])assert.throws(()=>validate(gear(null,item('S',[],type))));
  for(const type of ['ring','earring','necklace','bracelet'])assert.throws(()=>validate(gear(item('S',[],type))));
});
test('unknown stats, invalid numeric values, slot types and invalid rarity are rejected', () => {
  for (const value of [null, '', '20', NaN, Infinity, -1, 0, 1_000_000_001]) assert.throws(() => validate(gear(item('B', [line('damage-percent', value)]))));
  assert.throws(() => validate(gear(item('B', [line('imaginary-dps', 10)]))));
  assert.throws(() => validate(gear(item('B', [line('damage-flat', 1.5)]))));
  assert.throws(() => validate(gear(item('X'))));
  assert.throws(() => validate(gear(item('B', [], 'jewelry'))));
  assert.throws(() => validate(gear(null, item('B'))));
  validate(gear(item('E', [line('skill-damage', 1)])));
  assert.throws(() => validate(gear(item('E', [line('skill-damage', 2)]))));
});
test('equipment recipients and manual TA/tower unlock confirmations are validated', () => {
  for (const id of ['town-archers', 'worm']) {
    assert.throws(() => validateEquipment({ [id]: gear() }, catalog));
    validateEquipment({ [id]: gear(item(), null, true) }, catalog);
  }
  for (const id of ['castle', 'spring-water', 'power-glove', 'nonexistent']) assert.throws(() => validateEquipment({ [id]: gear() }, catalog));
  assert.throws(() => validateEquipment({ archer: gear(item('L', [line('leader-defense', 20)])) }, catalog));
  validateEquipment({ thor: gear(item('L', [line('leader-defense', 20)])) }, catalog);
  assert(!allowedStats('L', catalog.units.find(u => u.id === 'town-archers')).some(s => s.id === 'multishot'));
  assert(supportsEquipment(catalog.units.find(u => u.id === 'archer')));
});
test('U has three normal lines and one separate unique property, with partial entry allowed', () => {
  const u = { ...item('U', [line(), line(), line()]), unique: line('u-boss-hunter', 50) };
  validate(gear(u));
  validate(gear({ ...item('U', []), unique: null }));
  assert.throws(() => validate(gear(item('U', [line(), line(), line(), line()]))));
  assert.throws(() => validate(gear(item('U', [line('boss-damage', 50)]))));
  assert.throws(() => validate(gear(item('U', [line('skill-damage', 1)]))));
  assert.throws(() => validate(gear(item('U', [line('u-boss-hunter', 50)]))));
  for (const rarity of ['B','A','S','L','E']) assert.throws(() => validate(gear({ ...item(rarity, []), unique: line('u-boss-hunter', 50) })));
});
test('all 41 owner-provided unique properties preserve units, caps and provenance', () => {
  assert.equal(UNIQUE_PROPERTIES.length, 41);
  assert.equal(new Set(UNIQUE_PROPERTIES.map(p => p.id)).size, 41);
  assert(UNIQUE_PROPERTIES.every(p => p.source === U_PROPERTY_SOURCE && p.tier === 'unique'));
  assert.equal(UNIQUE_PROPERTIES.find(p => p.id === 'u-lightning-arrow-pierce-chance').minValue, 10);
  assert.equal(UNIQUE_PROPERTIES.find(p => p.id === 'u-sara-archer-trio').maxValue, 200);
  assert.equal(UNIQUE_PROPERTIES.find(p => p.id === 'u-meteor-burning-ground').unit, '%/s');
  assert.equal(UNIQUE_PROPERTIES.find(p => p.id === 'u-thunder-hammer-percent').maxValue, 50);
  assert.equal(UNIQUE_PROPERTIES.find(p => p.id === 'u-thunder-hammer-count').maxValue, 2);
  for (const p of UNIQUE_PROPERTIES) {
    const u = { ...item('U', []), unique: line(p.id, p.fixedValue ?? p.maxValue) };
    validate(gear(u));
    if (p.fixedValue === undefined) {
      assert.throws(() => validate(gear({ ...u, unique: line(p.id, p.maxValue + 1) })));
      assert.throws(() => validate(gear({ ...u, unique: line(p.id, 0) })));
    }
  }
});
test('unique numeric rolls, fixed effects and flat counts cannot be confused', () => {
  const check = (id, value) => validate(gear({ ...item('U', []), unique: line(id, value) }));
  check('u-mp-steal', 0.7);check('u-shock-wave', 1.5);check('u-thor-targets-air', true);
  for (const value of [1, false, 'true', null]) assert.throws(() => check('u-thor-targets-air', value));
  for (const id of ['u-fairy-small-worm-count','u-kraken-attack-count']) {
    check(id, 1);for(const value of [0, 2, true]) assert.throws(() => check(id, value));
  }
  assert.throws(() => check('u-multiple-shot', 1.5));
  assert.throws(() => check('u-lightning-arrow-pierce-chance', 9.9));
  assert.throws(() => check('u-mp-steal', 1.01));
  assert.throws(() => check('u-boss-hunter', '50'));
  assert.throws(() => check('u-unknown', 1));
  assert.throws(() => check('boss-damage', 50));
});
test('previous unverified U lines survive migration in both current profile and snapshots', () => {
  const oldU = item('U', [line(), line('boss-damage', 50), line('skill-damage', 1)]);
  const profile = { equipment: { archer: gear(oldU) } };
  const state = {profile:clone(profile), snapshots:[{profile:clone(profile)}]};
  migrateEquipmentState(state);
  validateEquipment(state.profile.equipment, catalog);
  assert.deepEqual(state.profile.equipment.archer.weapon.lines, [line()]);
  assert.deepEqual(state.profile.equipment.archer.weapon.legacyLines, oldU.lines.slice(1));
  assert.deepEqual(state.snapshots[0].profile.equipment, state.profile.equipment);
  const saved = JSON.stringify(state);migrateEquipmentState(state);assert.equal(JSON.stringify(state), saved);
  const modern = {profile:{equipment:{archer:gear({...oldU,unique:null})}}};
  migrateEquipmentState(modern);assert.throws(() => validateEquipment(modern.profile.equipment,catalog));
});
test('old v2 profiles remain valid; equipment survives full backup and historical snapshots', () => {
  const old = newProfile(); delete old.equipment; validateProfile(old, catalog);
  const state = initialState(clone(catalog));
  state.profile.equipment.archer = gear({...item('S', [line(), line('cooldown-percent', 5.5)]), level:100}, {...item('S', [], 'jewelry'), level:0});
  state.profile.equipment.thor = gear({...item('U', [line(),line(),line()]), unique:line('u-thor-targets-air', true)});
  state.snapshots.push({id:'gear-snapshot', label:'Equipment', createdAt:'2026-10-21T12:00:00Z', profile:clone(state.profile), catalog:clone(catalog),
    preset:{id:'gear-build',name:'Gear',version:'1',status:'custom',updated:'2026-10-21',sourceIds:[],description:'',changelog:[],variants:{general:[]}}});
  const restored = validateState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(restored.profile.equipment, state.profile.equipment);
  assert.equal(restored.profile.equipment.archer.weapon.level,100);
  assert.equal(restored.profile.equipment.archer.accessory.level,0);
  restored.profile.equipment.archer.weapon.level = 99;
  assert.equal(restored.snapshots[0].profile.equipment.archer.weapon.level,100);
  restored.profile.equipment.archer.weapon.lines[0].value = 15;
  assert.equal(restored.snapshots[0].profile.equipment.archer.weapon.lines[0].value, 20);
  const changed = clone(catalog); changed.units = changed.units.filter(u => u.id !== 'archer');
  assert.throws(() => validateProfile(state.profile, changed));
});


test('items without types validate and round-trip alongside legacy typed items',()=>{
  const state=initialState(clone(catalog));
  state.profile.equipment.archer=gear({rarity:'S',level:50,lines:[line()]},{rarity:'B',level:0,lines:[]});
  validateProfile(state.profile,catalog);
  const restored=validateState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(restored.profile.equipment,state.profile.equipment);
  assert.equal(Object.hasOwn(restored.profile.equipment.archer.weapon,'type'),false);
  validate(gear({...item(),type:null}));
});

test('editing legacy typed equipment keeps metadata without type controls or false unsaved changes',()=>{
  const previousDocument=globalThis.document, previousFormData=globalThis.FormData;
  const p=newProfile();p.equipment.archer=gear({...item('S',[],'bow'),level:50},{...item('B',[],'jewelry'),level:0});
  const fields=new Map([['weapon:rarity','S'],['weapon:level','50'],['accessory:rarity','B'],['accessory:level','0']]);
  globalThis.document={querySelector:()=>({})};globalThis.FormData=class{get(k){return fields.get(k)??null;}};
  try {
    const editor=createEquipmentEditor({getCatalog:()=>catalog,getProfile:()=>p,escape:String,onSave:(id,loadout)=>{validateEquipment({[id]:loadout},catalog);p.equipment[id]=loadout;}});
    assert.equal(editor.render(),'');assert.equal(editor.open('archer'),true);assert.equal(editor.isOpen(),true);
    const html=editor.render();assert.doesNotMatch(html,/name="(?:weapon|accessory):type"/);
    assert.equal(editor.hasChanges(),false);
    fields.set('weapon:level','75');assert.equal(editor.save(),true);
    assert.equal(p.equipment.archer.weapon.type,'bow');assert.equal(p.equipment.archer.accessory.type,'jewelry');
    assert.equal(p.equipment.archer.weapon.level,75);assert.equal(editor.hasChanges(),false);
  } finally {if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;globalThis.FormData=previousFormData;}
});
