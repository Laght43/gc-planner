import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initialState, clone, validateState, validateProfile, newProfile, recordAutoSnapshot, thinSnapshots, progressSince } from '../dist/core.js';

const catalog = JSON.parse(await readFile(new URL('../dist/data/catalog.json', import.meta.url), 'utf8'));
const preset = { id: 'custom-a', name: 'A', version: '1.0.0', description: '', status: 'custom', updated: '2026-11-01', sourceIds: [], changelog: [], variants: { general: [] } };
const fresh = () => { const s = initialState(clone(catalog)); s.profile.wave = 1000; s.profile.levels.thor = 100; return s; };
const at = (day, hour = 12) => new Date(2026, 10, day, hour);
const record = (state, day, hour, id = `auto-${day}-${hour}`) => recordAutoSnapshot(state, { preset, label: `Wave ${state.profile.wave}`, id, now: at(day, hour) });

test('one automatic snapshot per day holds the final state of that day', () => {
  const state = fresh();
  assert.equal(record(state, 1, 9), 'created');
  state.profile.wave = 1200; state.profile.levels.thor = 150;
  assert.equal(record(state, 1, 21), 'updated');
  assert.equal(state.snapshots.length, 1);
  assert.equal(state.snapshots[0].profile.wave, 1200);
  assert.equal(state.snapshots[0].profile.levels.thor, 150);
  assert.equal(state.snapshots[0].label, 'Wave 1200');
  assert.equal(state.snapshots[0].auto, true);
  assert.equal(Object.hasOwn(state.snapshots[0], 'catalog'), false); // the catalog copy is what makes manual snapshots large
  // A new day without progress records nothing; progress starts the next snapshot.
  assert.equal(record(state, 2, 9), null);
  state.profile.levels.thor = 151;
  assert.equal(record(state, 2, 10), 'created');
  assert.equal(state.snapshots.length, 2);
  validateState(state, []);
  // The stored copy is independent of later edits.
  state.profile.levels.thor = 999;
  assert.equal(state.snapshots[1].profile.levels.thor, 151);
});

test('automatic snapshots need a wave and never rewrite a manual snapshot', () => {
  const state = fresh();
  state.profile.wave = null;
  assert.equal(record(state, 1, 9), null);
  state.profile.wave = 1000;
  state.snapshots.push({ id: 'manual', label: 'Before event', createdAt: at(1, 8).toISOString(), profile: clone(state.profile), preset: clone(preset), catalog: clone(catalog) });
  assert.equal(record(state, 1, 9), null); // identical progress
  state.profile.wave = 1010;
  assert.equal(record(state, 1, 10), 'created');
  assert.equal(state.snapshots[0].id, 'manual'); assert.equal(state.snapshots[0].profile.wave, 1000);
  assert.equal(state.snapshots.length, 2);
});

test('old automatic snapshots thin out to one per week while manual ones stay', () => {
  const now = new Date(2026, 10, 30, 12);
  const snap = (daysAgo, auto, id) => ({ id, auto: auto || undefined, label: id, createdAt: new Date(now.getTime() - daysAgo * 86400000).toISOString(), profile: newProfile(), preset });
  const snapshots = [];
  for (let d = 200; d >= 0; d--) snapshots.push(snap(d, true, `auto-${d}`));
  snapshots.push(snap(150, false, 'manual-old'), snap(3, false, 'manual-new'));
  const thinned = thinSnapshots(snapshots, now);
  const ids = thinned.map(s => s.id);
  assert.equal(ids.includes('manual-old') && ids.includes('manual-new'), true);
  for (let d = 0; d <= 60; d++) assert.equal(ids.includes(`auto-${d}`), true, `recent day ${d}`);
  const old = thinned.filter(s => s.auto && Date.parse(s.createdAt) < now.getTime() - 60 * 86400000);
  assert.equal(old.length >= 19 && old.length <= 21, true, String(old.length)); // 140 days ≈ 20 weeks
  const weeks = old.map(s => Math.floor(Date.parse(s.createdAt) / (7 * 86400000)));
  assert.equal(new Set(weeks).size, old.length);
  assert.deepEqual(thinSnapshots(thinned, now).map(s => s.id), ids); // stable
  // Recording applies the same thinning, so daily history cannot hit the snapshot limit.
  const state = fresh(); state.snapshots = snapshots.map(s => ({ ...s, profile: clone(state.profile) }));
  state.profile.wave = 5000;
  assert.equal(recordAutoSnapshot(state, { preset, label: 'x', id: 'next', now: new Date(now.getTime() + 86400000) }), 'created');
  assert.equal(state.snapshots.length < 90, true);
});

test('progressSince compares with the last snapshot before today', () => {
  const state = fresh();
  assert.equal(progressSince(state.snapshots, state.profile, at(1)), null);
  record(state, 1, 9);
  state.profile.wave = 1500; state.profile.levels.thor = 180; state.profile.levels.zeus = 40; state.profile.levels.archer = null;
  record(state, 2, 9);
  // Today's rolling snapshot is skipped: the baseline is yesterday.
  const delta = progressSince(state.snapshots, state.profile, at(2, 18));
  assert.equal(delta.wave, 500);
  assert.deepEqual(delta.units, [{ id: 'thor', from: 100, to: 180, delta: 80 }]); // zeus is new, archer unknown: no fake deltas
  assert.equal(delta.since, at(1, 9).toISOString());
  assert.equal(progressSince(state.snapshots, state.profile, at(3)).wave, null); // nothing changed since day 2
});

test('optional gold fields are validated and absent in old saves', () => {
  const profile = newProfile();
  validateProfile(profile, catalog);
  for (const good of [null, 0, 350e6, 1e18]) validateProfile({ ...profile, gold: good, goldPerWave: good }, catalog);
  for (const bad of ['350M', -1, 1.5, 2e18, NaN]) assert.throws(() => validateProfile({ ...profile, gold: bad }, catalog), undefined, String(bad));
});

test('a manual snapshot in between does not start a second automatic snapshot that day', () => {
  const state = fresh();
  assert.equal(record(state, 3, 9), 'created');
  state.snapshots.push({ id: 'manual', label: 'Manual', createdAt: at(3, 12).toISOString(), profile: clone(state.profile), preset: clone(preset), catalog: clone(catalog) });
  state.profile.levels.thor = 300;
  assert.equal(record(state, 3, 18), 'updated');
  assert.equal(state.snapshots.filter(s => s.auto).length, 1);
  assert.equal(state.snapshots.find(s => s.auto).profile.levels.thor, 300);
});
