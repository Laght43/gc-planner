// Save format v3: no catalog in the save, and a changed catalog never locks the player out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initialState, clone, validateState, recordAutoSnapshot, snapshotProfile, MAX_SNAPSHOTS } from '../dist/core.js';
import { prepareState } from '../dist/migrations.js';
import { serializeBackup, parseBackup } from '../dist/backups.js';
import { createSaveStore, SAVE_KEY } from '../dist/save-store.js';
import { buildFromAccount } from '../dist/build-share.js';
import { supportsEquipment, needsEquipmentUnlock } from '../dist/equipment.js';
import { ORBS } from '../dist/orbs.js';
import { RUNES, runeGrantFor } from '../dist/runes.js';
import { convertV2 } from '../scripts/convert-v2-to-v3.mjs';
import { withApp } from './helpers/app-harness.mjs';

const catalog = JSON.parse(await readFile(new URL('../dist/data/catalog.json', import.meta.url), 'utf8'));
const unit = id => catalog.units.find(u => u.id === id);
const QUOTA = 5_000_000;
/** localStorage with a browser-like limit on the total length of keys and values. */
function limitedStorage(limit = QUOTA) {
  const data = new Map();
  const used = () => [...data].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
  return { data, used, getItem: key => data.get(key) ?? null,
    setItem(key, value) {
      if (used() - (data.has(key) ? key.length + data.get(key).length : 0) + key.length + value.length > limit) throw new Error('QuotaExceededError');
      data.set(key, value);
    } };
}
const locks = { request: async (_name, _options, callback) => callback() };

/** Every unit levelled and promoted, every wearable slot filled, every orb owned. */
function filledState() {
  const state = initialState(), profile = state.profile;
  Object.assign(profile, { name: 'Filled account', wave: 1234567, gold: 123456789012, goldPerWave: 1234567890 });
  for (const u of catalog.units) {
    profile.levels[u.id] = u.maxLevel ?? 123456;
    if (u.promotions.length) profile.promotions[u.id] = u.promotions.at(-1).id;
    if (!supportsEquipment(u)) continue;
    const grant = RUNES.find(r => r.grants && r.grants === runeGrantFor(u));
    const item = () => ({ rarity: 'E', level: 100,
      lines: [{ statId: 'damage-percent', value: 123.45 }, { statId: 'critical-damage', value: 123.45 }, { statId: 'boss-damage', value: 45.5 }, { statId: 'skill-critical-damage', value: 1 }],
      runes: [grant ? { runeId: grant.id, value: true } : { runeId: 'rune-boss-damage', value: 15 }, { runeId: 'rune-damage-flat', value: 50 }] });
    profile.equipment[u.id] = { unlocked: needsEquipmentUnlock(u), weapon: item(), accessory: item() };
  }
  profile.orbs = { inventory: Object.fromEntries(ORBS.map(o => [o.id, { values: Object.fromEntries(o.bonuses.map(b => [b.id, b.max])) }])), assignments: { archer: 'power' }, unlocks: {} };
  const { preset } = buildFromAccount(profile, catalog, { id: 'custom-3f1c9a52-7f0e-4c1e-9d0a-5b1f3f0f8a11', name: 'Main build', today: '2026-12-22' });
  state.customPresets = [preset]; state.activePreset = preset.id;
  return state;
}
const manualSnapshot = (state, i) => ({ id: `3f1c9a52-7f0e-4c1e-9d0a-${String(i).padStart(12, '0')}`, label: `Wave 1,234,567 #${i}`, createdAt: new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString(),
  profile: snapshotProfile(state.profile), preset: clone(state.customPresets[0]) });

test('the full snapshot history of a filled account fits in localStorage together with its backup', async () => {
  const state = filledState();
  assert.equal(MAX_SNAPSHOTS, 200);
  for (let i = 0; i < MAX_SNAPSHOTS; i++) state.snapshots.push(manualSnapshot(state, i));
  validateState(state, catalog);
  const storage = limitedStorage(), store = createSaveStore({ storage, locks });
  store.accept(null);
  await store.write(state);
  await store.write(state, { backupOriginal: true });
  assert.equal(parseBackup(storage.getItem(SAVE_KEY)).snapshots.length, MAX_SNAPSHOTS);
  assert.equal(parseBackup(storage.getItem(SAVE_KEY + ':backup-before-change')).snapshots.length, MAX_SNAPSHOTS);
  assert(storage.used() < QUOTA, `${storage.used()} characters`);
  state.snapshots.push(manualSnapshot(state, MAX_SNAPSHOTS));
  assert.throws(() => validateState(state, catalog), /limit/i);
});

test('a manual snapshot taken in the app holds progress and the build, without catalog, gear or orbs', async () => {
  const state = filledState();
  await withApp(serializeBackup(state), async app => {
    await app.submit('snapshot-form', { label: 'Milestone' });
    const [snapshot] = app.save().snapshots;
    assert.deepEqual(Object.keys(snapshot).sort(), ['createdAt', 'id', 'label', 'preset', 'profile']);
    assert.deepEqual(snapshot.profile.levels, state.profile.levels);
    assert.deepEqual(snapshot.profile.promotions, state.profile.promotions);
    assert.equal(snapshot.profile.gold, state.profile.gold);
    assert.equal(snapshot.profile.equipment, undefined); assert.equal(snapshot.profile.orbs, undefined);
    assert.equal(app.save().catalog, undefined);
    assert.deepEqual(app.save().profile.equipment, state.profile.equipment); // the account keeps its gear
  });
});

test('at the limit an automatic snapshot replaces the oldest automatic one and never a manual one', () => {
  const state = filledState(), now = new Date('2026-12-22T12:00:00Z');
  for (let i = 0; i < MAX_SNAPSHOTS; i++) state.snapshots.push(manualSnapshot(state, i));
  state.profile.wave++;
  assert.equal(recordAutoSnapshot(state, { preset: state.customPresets[0], label: 'Auto', id: 'auto-new', now }), null);
  assert.equal(state.snapshots.length, MAX_SNAPSHOTS);
  state.snapshots[5].auto = true; state.snapshots[90].auto = true;
  const oldest = state.snapshots[5].id, newer = state.snapshots[90].id;
  assert.equal(recordAutoSnapshot(state, { preset: state.customPresets[0], label: 'Auto', id: 'auto-new', now }), 'created');
  assert.equal(state.snapshots.length, MAX_SNAPSHOTS);
  assert.equal(state.snapshots.some(s => s.id === oldest), false);
  assert.equal(state.snapshots.some(s => s.id === newer), true);
  assert.equal(state.snapshots.at(-1).profile.equipment, undefined);
});

/** A save written while the catalog still had `retired-hero` and Archer's `retired-branch`. */
function saveWithRetiredUnit() {
  const state = initialState();
  Object.assign(state.profile, { name: 'Player', wave: 1000, levels: { thor: 100, 'retired-hero': 50, archer: 70 }, promotions: { 'retired-hero': 'x', archer: 'retired-branch' },
    equipment: { 'retired-hero': { unlocked: false, weapon: { rarity: 'S', level: 1, lines: [] }, accessory: null } },
    orbs: { inventory: { power: { values: { damage: 15 } } }, assignments: { 'retired-hero': 'power' }, unlocks: { 'retired-hero': true } } });
  const row = (unitId, promotionId, priority) => ({ unitId, name: unitId, roleId: 'dps', promotionId, mode: 'ratio', value: .1, priority, notes: '' });
  state.customPresets = [{ id: 'build', name: 'Build', version: '1', description: '', status: 'custom', updated: '2026-12-01', sourceIds: [], changelog: [],
    variants: { general: [row('thor', null, 1), row('retired-hero', 'x', 2), row('archer', 'retired-branch', 3)] } }];
  state.activePreset = 'build';
  state.snapshots = [{ id: 'one', label: 'One', createdAt: '2026-12-01T00:00:00Z', profile: snapshotProfile(state.profile), preset: clone(state.customPresets[0]) }];
  return state;
}

test('unknown units and promotions are skipped everywhere and reported once', () => {
  const input = saveWithRetiredUnit(), original = clone(input);
  const { state, notices } = prepareState(input, catalog);
  assert.deepEqual(input, original);
  assert.deepEqual(notices, [{ type: 'unit', id: 'retired-hero' }, { type: 'promotion', id: 'retired-branch', unitId: 'archer' }]);
  for (const { profile, preset } of [{ profile: state.profile, preset: state.customPresets[0] }, state.snapshots[0]]) {
    assert.deepEqual(profile.levels, { thor: 100, archer: 70 }); assert.deepEqual(profile.promotions, {});
    assert.deepEqual(preset.variants.general.map(e => [e.unitId, e.promotionId]), [['thor', null], ['archer', null]]);
  }
  assert.deepEqual(state.profile.equipment, {});
  assert.deepEqual(state.profile.orbs, { inventory: { power: { values: { damage: 15 } } }, assignments: {}, unlocks: {} }); // the orb itself is kept
  assert.deepEqual(prepareState(state, catalog), { state, notices: [] });
});

test('a save with an unknown unit opens, names what was skipped, keeps a backup and goes on saving', async () => {
  const raw = serializeBackup(saveWithRetiredUnit());
  await withApp(raw, async app => {
    assert.match(app.nodes['#app'].innerHTML, /retired-hero/); assert.match(app.nodes['#app'].innerHTML, /retired-branch/);
    assert.doesNotMatch(app.nodes['#app'].innerHTML, /notice danger/);
    assert.equal(app.storage.get(SAVE_KEY + ':backup-before-change'), raw);
    assert.deepEqual(app.save().profile.levels, { thor: 100, archer: 70 });
    await app.edit('level', 120, 'thor');
    assert.equal(app.save().profile.levels.thor, 120);
    await app.click({ action: 'dismiss-notices' });
    assert.doesNotMatch(app.nodes['#app'].innerHTML, /retired-hero/);
  });
});

test('levels and targets above a lowered cap load unchanged and do not block other edits', async () => {
  const state = initialState(), cap = unit('mirror').maxLevel;
  Object.assign(state.profile, { name: 'Player', wave: 1000, levels: { mirror: cap + 50, thor: 100 } });
  state.customPresets = [{ id: 'build', name: 'Build', version: '1', description: '', status: 'custom', updated: '2026-12-01', sourceIds: [], changelog: [],
    variants: { general: [{ unitId: 'mirror', name: 'Mirror', roleId: 'dps', promotionId: null, mode: 'fixed', value: cap + 50, priority: 1, notes: '' }] } }];
  state.activePreset = 'build';
  state.snapshots = [{ id: 'one', label: 'One', createdAt: '2026-12-01T00:00:00Z', profile: snapshotProfile(state.profile), preset: clone(state.customPresets[0]) }];
  assert.deepEqual(prepareState(state, catalog), { state, notices: [] });
  await withApp(serializeBackup(state), async app => {
    await app.edit('level', 101, 'thor');
    assert.deepEqual(app.save().profile.levels, { mirror: cap + 50, thor: 101 });
    // New input still has to respect the cap.
    await app.edit('level', cap + 1, 'mirror');
    assert.equal(app.save().profile.levels.mirror, cap + 50);
    await app.edit('level', cap, 'mirror');
    assert.equal(app.save().profile.levels.mirror, cap);
  });
});

test('damaged values are still rejected; only unknown references are forgiven', () => {
  for (const damage of [s => { s.profile.levels.thor = 'x'; }, s => { s.profile.levels.thor = -1; }, s => { s.profile = null; }, s => { s.profile.promotions.archer = 5; },
    s => { s.customPresets[0].variants.general[0].mode = 'magic'; }, s => { s.snapshots[0].createdAt = 'never'; }, s => { s.schemaVersion = 2; }, s => { s.schemaVersion = 4; }]) {
    const state = saveWithRetiredUnit(); damage(state);
    assert.throws(() => prepareState(state, catalog));
  }
  for (const invalid of [null, {}, [], 'text']) assert.throws(() => prepareState(invalid, catalog));
});

test('the one-off script turns a v2 export into a file the app accepts and loses nothing but catalogs and snapshot gear', () => {
  const current = filledState();
  current.snapshots.push(manualSnapshot(current, 1), { ...manualSnapshot(current, 2), auto: true });
  const v2 = clone(current);
  v2.schemaVersion = 2; v2.catalog = clone(catalog);
  v2.catalog.units.push({ ...clone(unit('thor')), id: 'unit-custom', name: 'Custom' });
  v2.profile.levels['unit-custom'] = 5;
  v2.snapshots[0].catalog = clone(catalog);
  for (const s of v2.snapshots) Object.assign(s.profile, { equipment: clone(v2.profile.equipment), orbs: clone(v2.profile.orbs) });
  const original = clone(v2), converted = convertV2(v2);
  assert.deepEqual(v2, original);
  assert.deepEqual(converted, { ...current, profile: { ...current.profile, levels: { ...current.profile.levels, 'unit-custom': 5 } } });
  const { state, notices } = prepareState(converted, catalog);
  assert.deepEqual(state, current);
  assert.deepEqual(notices, [{ type: 'unit', id: 'unit-custom' }]);
  assert.throws(() => prepareState(v2, catalog), /older GC Planner/);
  assert.throws(() => convertV2(current), /v2/);
});
