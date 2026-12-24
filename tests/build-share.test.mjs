import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { analyze, clone, newProfile, ratioForLevel, ratioTarget } from '../dist/core.js';
import { exportBuild, importBuild, encodeBuildLink, decodeBuildLink, buildFromAccount, BUILD_FORMAT } from '../dist/build-share.js';

const catalog = JSON.parse(await readFile(new URL('../dist/data/catalog.json', import.meta.url), 'utf8'));
const account = () => ({ ...newProfile(), wave: 120000, levels: { 'town-archers': 11200, castle: 6900, thor: 5100, zeus: 3551, archer: 3780, 'white-mage': 21, mirror: 40, 'power-glove': 3, hunter: null }, promotions: { archer: 'dark-lightning-archer' } });
const options = { id: 'custom-test', name: 'From account', today: '2026-11-14' };

test('ratioForLevel returns the shortest ratio that reproduces the level exactly', () => {
  assert.equal(ratioForLevel(5100, 120000), 0.0425);
  assert.equal(ratioForLevel(3600, 120000), 0.03);
  for (const [level, wave] of [[3551, 120000], [1, 999999], [7, 3], [123456, 987654], [11200, 120001], [5000, 1000000000]]) {
    const ratio = ratioForLevel(level, wave);
    assert.notEqual(ratio, null, `${level}/${wave}`);
    assert.equal(ratioTarget(wave, ratio), level, `${level}/${wave} via ${ratio}`);
  }
  assert.equal(ratioForLevel(0, 1000), null);
  assert.equal(ratioForLevel(100, null), null);
  assert.equal(ratioForLevel(1000, 1), null); // would need a ratio above 100
  assert.equal(ratioForLevel(5, 1000000000), null); // below the smallest ratio a build accepts
});

test('a build derived from the account starts fully on target and invents no numbers', () => {
  const profile = account();
  const { preset, skipped } = buildFromAccount(profile, catalog, options);
  assert.deepEqual(skipped, []);
  const byId = Object.fromEntries(preset.variants.general.map(e => [e.unitId, e]));
  assert.equal(byId.thor.mode, 'ratio'); assert.equal(byId.thor.value, 0.0425);
  assert.equal(byId.castle.mode, 'ratio'); assert.equal(byId['town-archers'].mode, 'ratio');
  assert.equal(byId.archer.promotionId, 'dark-lightning-archer');
  assert.deepEqual([byId.mirror.mode, byId.mirror.value], ['fixed', 99]);            // small cap: aim at the cap
  assert.deepEqual([byId['power-glove'].mode, byId['power-glove'].value], ['fixed', 10]);
  assert.deepEqual([byId['white-mage'].mode, byId['white-mage'].value], ['none', null]); // crystals, cap 10 000
  assert.deepEqual([byId.hunter.mode, byId.hunter.value], ['none', null]);            // level unknown
  const rows = analyze(preset, profile, null, catalog).rows;
  for (const id of ['thor', 'zeus', 'archer', 'castle', 'town-archers']) assert.equal(rows.find(r => r.unitId === id).deficit, 0, id);
});

test('Devil Horn keeps its current level, so an otherwise maxed account is at 100%', () => {
  const profile = account();
  profile.levels = { 'town-archers': 11200, castle: 6900, thor: 5100, 'devil-horn': 1, mirror: 99, 'power-glove': 10, 'altar-of-tree': 11 };
  const build = () => buildFromAccount(profile, catalog, options).preset;
  const dh = () => { const e = build().variants.general.find(e => e.unitId === 'devil-horn'); return [e.mode, e.value]; };
  assert.deepEqual(dh(), ['fixed', 1]);
  assert.equal(analyze(build(), profile, null, catalog).readiness, 100);
  profile.levels['devil-horn'] = 4; assert.deepEqual(dh(), ['fixed', 4]);
  profile.levels['devil-horn'] = 9; assert.deepEqual(dh(), ['fixed', 5]); // a stored level above the cap still gives a valid build
  profile.levels['devil-horn'] = null; assert.deepEqual(dh(), ['none', null]);
  assert.equal(analyze(build(), profile, null, catalog).readiness, 100);
});

test('account builds respect slot limits and keep the highest levels', () => {
  const profile = account();
  const leaders = catalog.units.filter(u => u.kind === 'leader');
  const others = leaders.filter(u => u.id !== 'thor').slice(0, 3);
  others.forEach((u, i) => { profile.levels[u.id] = 1000 * (i + 1); });
  const { preset, skipped } = buildFromAccount(profile, catalog, options);
  const kept = preset.variants.general.filter(e => leaders.some(u => u.id === e.unitId));
  assert.deepEqual(kept.map(e => e.unitId), ['thor']); // one leader slot: 5100 is the highest level
  assert.deepEqual(skipped.sort(), others.map(u => u.name).sort());
  const empty = buildFromAccount(newProfile(), catalog, options).preset;
  assert.deepEqual(empty.variants.general.map(e => [e.unitId, e.mode]), [['town-archers', 'none'], ['castle', 'none']]);
});

test('builds survive the file and link round trips', () => {
  const { preset } = buildFromAccount(account(), catalog, options);
  preset.name = 'Блискавка ⚡'; preset.variants.general[2].notes = 'core';
  const viaFile = importBuild(JSON.parse(JSON.stringify(exportBuild(preset))), catalog, { id: 'custom-file', today: '2026-11-15' });
  assert.equal(viaFile.name, 'Блискавка ⚡'); assert.equal(viaFile.status, 'custom'); assert.equal(viaFile.id, 'custom-file');
  const strip = p => p.variants.general.map(({ unitId, mode, value, roleId, promotionId }) => ({ unitId, mode, value, roleId, promotionId }));
  assert.deepEqual(strip(viaFile), strip(preset));
  assert.equal(viaFile.variants.general[2].notes, 'core');
  const link = encodeBuildLink(preset);
  assert.match(link, /^build=[A-Za-z0-9_-]+$/);
  const viaLink = importBuild(decodeBuildLink('#' + link), catalog, { id: 'custom-link', today: '2026-11-15' });
  assert.deepEqual(strip(viaLink), strip(preset)); assert.equal(viaLink.name, 'Блискавка ⚡');
});

test('imports reject foreign files, unknown units and invalid targets', () => {
  const today = { id: 'custom-x', today: '2026-11-15' };
  assert.throws(() => importBuild({ profile: {} }, catalog, today), /not a GC Planner build/);
  assert.throws(() => importBuild({ format: BUILD_FORMAT, version: 1, name: 'X', entries: [{ unitId: 'made-up-hero', mode: 'ratio', value: 0.1 }] }, catalog, today), /made-up-hero/);
  assert.throws(() => importBuild({ format: BUILD_FORMAT, version: 1, name: 'X', entries: [{ unitId: 'mirror', mode: 'fixed', value: 500 }] }, catalog, today), /above the max level/);
  assert.throws(() => importBuild({ format: BUILD_FORMAT, version: 1, name: 'X', entries: [{ unitId: 'thor', mode: 'ratio', value: 'DROP' }] }, catalog, today));
  for (const bad of ['build=', 'build=%%%', 'build=' + 'A'.repeat(30000), 'presets']) assert.throws(() => decodeBuildLink(bad), /damaged/);
  // Unknown roles and foreign promotions fall back instead of breaking references.
  const lenient = importBuild({ format: BUILD_FORMAT, version: 1, name: ' Trim ', entries: [{ unitId: 'archer', mode: 'none', roleId: 'ghost', promotionId: 'pure-wizard' }, { unitId: 'archer', mode: 'none' }] }, clone(catalog), today);
  const archer = lenient.variants.general.find(e => e.unitId === 'archer');
  assert.equal(lenient.name, 'Trim'); assert.equal(archer.promotionId, null); assert.equal(archer.roleId, catalog.roles[0].id);
  assert.equal(lenient.variants.general.filter(e => e.unitId === 'archer').length, 1);
});
