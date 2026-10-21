import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { newProfile, initialState, clone, validateProfile, validateState } from '../dist/core.js';
import { ORBS, orbById, emptyOrbState, validateOrbState, applyOrbDraft, supportsOrb } from '../dist/orbs.js';
const catalog = JSON.parse(await readFile(new URL('../dist/data/catalog.json', import.meta.url), 'utf8'));
const account = () => ({ ...newProfile(), levels: { archer:10000, thor:10000, 'town-archers':10000, worm:10000 }, orbs:emptyOrbState() });
const equip = (p, unitId='archer', orbId='power', values={damage:15}, unlocked=false) => applyOrbDraft(p,unitId,{orbId,values,unlocked});

test('verified orb definitions use explicit finite min/max and stable source references', () => {
  assert.equal(new Set(ORBS.map(o=>o.id)).size,ORBS.length);
  assert.equal(ORBS.filter(o=>o.pending).length,0);
  assert.deepEqual(orbById('physical').bonuses.map(b=>[b.min,b.max]),[[5,15],[20,20]]);
  assert.deepEqual(orbById('cold').bonuses.map(b=>[b.min,b.max]),[[15,30]]);
  assert.deepEqual(orbById('fire').bonuses.map(b=>[b.min,b.max]),[[75,125]]);
  for(const orb of ORBS.filter(o=>!o.pending)) {
    assert(new URL(orb.source).protocol==='https:');assert(orb.bonuses.length);
    for(const b of orb.bonuses)assert(Number.isFinite(b.min)&&Number.isFinite(b.max)&&b.min<=b.max);
  }
  assert.deepEqual(orbById('luck').bonuses.map(b=>[b.min,b.max]),[[10,25]]);
  assert.deepEqual(orbById('agility').bonuses.map(b=>[b.min,b.max]),[[20,40]]);
});
test('unit level gate accepts exactly 10000 and blocks lower, unknown and malformed levels', () => {
  const p=account();equip(p);validateProfile(p,catalog);
  for(const level of [9999,1,0,null,undefined,'10000',NaN]) {
    const copy=clone(p);copy.levels.archer=level;assert.throws(()=>validateOrbState(copy,catalog));
  }
  const above=clone(p);above.levels.archer=10001;validateProfile(above,catalog);
});
test('one orb cannot be assigned twice, including to a unit outside the active preset', () => {
  const p=account();equip(p);equip(p,'thor');assert.throws(()=>validateProfile(p,catalog),/already equipped|уже надітий/);
  delete p.orbs.assignments.thor;equip(p,'thor','agility',{'attack-speed':35});validateProfile(p,catalog);
});
test('unequipping keeps the same rolled values for reassignment without duplicates', () => {
  const p=account();equip(p,'archer','luck',{'critical-chance':21.5});
  applyOrbDraft(p,'archer',{orbId:null,values:{},unlocked:false});
  assert.deepEqual(p.orbs.inventory.luck.values,{'critical-chance':21.5});
  equip(p,'thor','luck',p.orbs.inventory.luck.values);validateProfile(p,catalog);
  assert.deepEqual(p.orbs.assignments,{thor:'luck'});
});
test('every verified random and fixed bonus enforces both bounds and numeric shape', () => {
  for(const o of ORBS.filter(o=>!o.pending)) {
    const baseline=Object.fromEntries(o.bonuses.map(b=>[b.id,b.min]));
    for(const b of o.bonuses) {
      for(const value of [b.min,b.max]) {const p=account();equip(p,'archer',o.id,{...baseline,[b.id]:value});validateOrbState(p,catalog);}
      for(const value of [b.min-0.01,b.max+0.01,null,'1',Infinity,NaN]) {const p=account();equip(p,'archer',o.id,{...baseline,[b.id]:value});assert.throws(()=>validateOrbState(p,catalog));}
    }
  }
  const p=account();equip(p,'archer','frozen',{targets:1.5});assert.throws(()=>validateOrbState(p,catalog));
});
test('TA and combat towers need their own skill-tree unlock, independent of equipment slots', () => {
  for(const id of ['town-archers','worm']) {
    const p=account();equip(p,id);assert.throws(()=>validateProfile(p,catalog),/skill-tree|дереві/);
    p.orbs.unlocks[id]=true;validateProfile(p,catalog);
  }
  for(const id of ['castle','spring-water','mirror','tree','trophy','power-glove','not-real']) {
    const p=account();p.levels[id]=10000;equip(p,id,'power',{damage:15},true);assert.throws(()=>validateOrbState(p,catalog));
  }
  assert(!supportsOrb(catalog.units.find(u=>u.id==='tree')));
});
test('unknown orb IDs, missing inventory, pending ranges and invalid state structures are rejected', () => {
  const p=account();p.orbs.assignments.archer='power';assert.throws(()=>validateOrbState(p,catalog));
  for(const id of ['made-up',...ORBS.filter(o=>o.pending).map(o=>o.id)]) {
    const copy=account();equip(copy,'archer',id,{});assert.throws(()=>validateOrbState(copy,catalog));
  }
  for(const state of [null,[],{inventory:{},assignments:[],unlocks:{}},{inventory:{},assignments:{},unlocks:{archer:true}}])assert.throws(()=>validateOrbState({...account(),orbs:state},catalog));
});
test('old saves without orbs work; backup and snapshots retain independent inventory and assignments', () => {
  validateProfile(newProfile(),catalog);
  const state=initialState(clone(catalog));state.profile=account();equip(state.profile);
  state.snapshots.push({id:'orb-snapshot',label:'Orbs',createdAt:'2026-10-21T12:00:00Z',profile:clone(state.profile),catalog:clone(catalog),
    preset:{id:'orb-build',name:'Orbs',version:'1',status:'custom',updated:'2026-10-21',sourceIds:[],description:'',changelog:[],variants:{general:[]}}});
  const imported=validateState(JSON.parse(JSON.stringify(state)));assert.deepEqual(imported.profile.orbs,state.profile.orbs);
  imported.profile.orbs.inventory.power.values.damage=20;assert.equal(imported.snapshots[0].profile.orbs.inventory.power.values.damage,15);
});
