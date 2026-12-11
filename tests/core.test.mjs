import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { analyze, evaluate, sortUpgrades, numberValue, validateState, validatePreset, initialState, newProfile, demoProfile, migrateGlobalDh, compareSnapshots, clone } from '../dist/core.js';
const { presets } = JSON.parse(await readFile(new URL('../dist/data/presets.json', import.meta.url), 'utf8'));
const catalog = JSON.parse(await readFile(new URL('../dist/data/catalog.json', import.meta.url), 'utf8'));
const e = (id, value = .05, mode = 'ratio', priority = 1) => ({ unitId:id, name:id, roleId:'dps', promotionId:null, mode, value, priority, notes:'' });
const p = (wave, levels) => ({ ...newProfile(), wave, levels });
const samplePreset = { id:'sample-preset', name:'Sample', version:'1.0.0', description:'', status:'custom', updated:'2026-10-20', sourceIds:[], changelog:[], variants:{ general:[e('town-archers',.1,'ratio',1),e('thor',.055,'ratio',2)] } };
const preset = rows => ({ ...clone(samplePreset), variants: { general: rows } });

test('targets use ceil, current ratio and signed difference are separate', () => {
  const r = evaluate(e('thor', .055), p(120000, { thor:6200 }));
  assert.equal(r.target, 6600); assert.equal(r.deficit, 400); assert.equal(r.difference,-400);
  assert.equal(r.actualRatio,6200/120000); assert.equal(r.status,'close');
  assert.equal(evaluate(e('thor',.055),p(111874,{thor:0})).target,6154);
});
test('floating point roundoff cannot add an extra whole target level', () => {
  assert.equal(evaluate(e('x',.07),p(100,{x:0})).target,7);
});
test('blank and zero are distinct; blank input never creates false readiness', () => {
  assert.equal(numberValue('',{nullable:true}),null);
  assert.equal(numberValue('0',{nullable:true}),0);
  const a=analyze(preset([e('thor'),e('zeus')]),p(100,{thor:5}));
  assert.equal(a.readiness,null);assert.equal(a.known,1);assert.equal(a.total,2);
  assert.equal(analyze(preset([e('thor')]),p(100,{thor:0})).readiness,0);
});
test('fixed supports work without wave; optional and untargeted never enter queue', () => {
  const a=analyze(preset([e('support',31,'fixed'),e('optional',null,'optional'),e('none',null,'none')]),p(null,{support:20,optional:0,none:0}));
  assert.equal(a.total,1);assert.equal(a.rows[0].target,31);
  assert.equal(sortUpgrades(a.rows).length,1);assert.equal(a.rows[0].deficit,11);
});
test('overlevel cannot compensate for weak units; empty preset is not 100%', () => {
  assert.equal(analyze(preset([e('a'),e('b')]),p(100,{a:10,b:0})).readiness,50);
  assert.equal(analyze(preset([]),p(100,{})).readiness,null);
});
test('status boundaries are exact, including 110%', () => {
  const statuses=[79,80,99,100,110,111].map(n=>evaluate(e('a',1),p(100,{a:n})).status);
  assert.deepEqual(statuses,['behind','close','close','ready','ready','over']);
});
test('priority sorts relative, absolute and preset order independently', () => {
  const a=analyze(preset([e('ta',.1,'ratio',1),e('thor',.05,'ratio',2),e('zeus',.04,'ratio',3)]),p(100000,{ta:8000,thor:3500,zeus:3800}));
  assert.deepEqual(sortUpgrades(a.rows,'relative').map(r=>r.unitId),['thor','ta','zeus']);
  assert.deepEqual(sortUpgrades(a.rows,'absolute').map(r=>r.unitId),['ta','thor','zeus']);
  assert.deepEqual(sortUpgrades(a.rows,'priority').map(r=>r.unitId),['ta','thor','zeus']);
});
test('DH fallback never pretends to be a verified DH variant', () => {
  const pr=preset([e('a',.05)]);pr.variants['2']=[e('a',.08)];
  const account=p(100,{a:5});
  assert.equal(analyze(pr,account,1).specific,false);
  assert.equal(analyze(pr,account,2).specific,true);
  assert.equal(analyze(pr,account,2).rows[0].target,8);
});
test('new profiles omit global DH; default analysis ignores legacy DH settings and DH0 variants', () => {
  for (const profile of [newProfile(), demoProfile()]) assert.equal(Object.hasOwn(profile, 'dh'), false);
  const pr = preset([e('thor', .05)]);
  pr.variants['0'] = [e('thor', .08)];
  const account = { ...p(100, { thor: 5 }), dh: 0 };
  assert.equal(analyze(pr, account).rows[0].target, 5);
  account.dh = 5;
  assert.equal(analyze(pr, account).rows[0].target, 5);
});
test('old backups and snapshots lose global DH on restore/export without changing Devil Horn or presets', () => {
  const state = initialState(clone(catalog));
  state.profile.dh = 5;
  state.profile.levels['devil-horn'] = 3;
  state.catalog.dhModes = [{ id: '0', name: 'No DH', enabled: true }];
  const legacyPreset = clone(samplePreset);
  legacyPreset.variants['0'] = clone(legacyPreset.variants.general);
  state.customPresets = [clone(legacyPreset)];
  state.snapshots = [{ id: 'old-snapshot', label: 'Old snapshot', createdAt: '2026-10-21T12:00:00Z',
    profile: clone(state.profile), catalog: clone(state.catalog), preset: clone(legacyPreset) }];
  state.snapshots[0].profile.dh = 0;
  const restored = validateState(JSON.parse(JSON.stringify(state)));
  const exported = JSON.parse(JSON.stringify(restored));
  for (const record of [exported, ...exported.snapshots]) {
    assert.equal(Object.hasOwn(record.profile, 'dh'), false);
    assert.equal(Object.hasOwn(record.catalog, 'dhModes'), false);
    assert.equal(record.profile.levels['devil-horn'], 3);
  }
  assert.deepEqual(exported.customPresets, state.customPresets);
  assert.deepEqual(exported.snapshots[0].preset, legacyPreset);
  assert.equal(migrateGlobalDh(restored), false);
  validateState(exported);
});
test('number parser rejects invalid, fractional levels, infinity and negatives', () => {
  for(const v of [-1,NaN,Infinity,1.5,'no','1e999',{},true])assert.throws(()=>numberValue(v));
  assert.throws(()=>numberValue(0,{min:1}));
  assert.equal(numberValue('0,055',{integer:false}),.055);
});
test('preset validator rejects duplicate IDs and invalid target modes', () => {
  assert.throws(()=>validatePreset(preset([e('x'),e('x')])));
  assert.throws(()=>validatePreset(preset([e('x',0)])));
  assert.throws(()=>validatePreset(preset([e('x',2,'invented')])));
  assert.throws(()=>validatePreset(preset([e('__proto__')])));
  assert.throws(()=>validatePreset(preset([e('constructor')])));
});
test('backup round trip and invalid snapshots; cloned presets cannot overwrite builtins', () => {
  const s=initialState(clone(catalog));assert.deepEqual(validateState(JSON.parse(JSON.stringify(s)),presets),s);
  s.schemaVersion=999;assert.throws(()=>validateState(s,presets));s.schemaVersion=2;
  const builtin={...clone(samplePreset),id:'builtin-1',status:'community'};
  s.customPresets=[{...clone(builtin),status:'custom'}];assert.throws(()=>validateState(s,[builtin]));
  s.customPresets=[];s.snapshots=[{}];assert.throws(()=>validateState(s,presets));
});
test('backup rejects numeric strings, absent wave, and malformed save timestamps', () => {
  const s=initialState(clone(catalog));s.profile.wave='120000';assert.throws(()=>validateState(s,presets));
  delete s.profile.wave;assert.throws(()=>validateState(s,presets));
  s.profile.wave=120000;s.profile.levels.thor='6200';assert.throws(()=>validateState(s,presets));
  s.profile.levels.thor=6200;s.updatedAt='invalid';assert.throws(()=>validateState(s,presets));
});
test('snapshots retain original preset and compare real elapsed time and missing data', () => {
  const original=clone(samplePreset);
  const a={createdAt:'2026-10-11T10:00:00Z',profile:p(90843,{thor:4000}),preset:clone(original)};
  const b={createdAt:'2026-10-19T10:00:00Z',profile:p(111874,{thor:6200,zeus:5100}),preset:clone(original)};
  original.variants.general[0].value=.9;
  assert.equal(a.preset.variants.general[0].value,.1);
  const c=compareSnapshots(a,b);assert.equal(c.days,8);assert.equal(c.waveDelta,21031);
  assert.equal(c.wavesPerDay,21031/8);assert.equal(c.units[0].delta,2200);
  assert.equal(c.units[1].delta,null);
  assert.equal(compareSnapshots(b,a).wavesPerDay,null);
  assert.equal(compareSnapshots(a,a).wavesPerDay,null);
});

test('profile promotions reject prototype keys and oversized maps without a catalog', async () => {
  const { newProfile, validateProfile } = await import('../dist/core.js');
  const p = newProfile();
  p.promotions = JSON.parse('{"constructor":"x"}');
  assert.throws(() => validateProfile(p), /promotion/i);
  p.promotions = Object.fromEntries(Array.from({ length: 501 }, (_, i) => [`u${i}`, 'x']));
  assert.throws(() => validateProfile(p));
});
