// Asking the browser to keep the data, and the reminder to download a copy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDataSafety, SAFETY_KEY } from '../dist/data-safety.js';
import { initialState } from '../dist/core.js';
import { serializeBackup } from '../dist/backups.js';
import { withApp } from './helpers/app-harness.mjs';

const DAY = 86400000, ago = days => new Date(Date.now() - days * DAY).toISOString();
const memory = () => { const map = new Map(); return { map, getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) }; };

test('the reminder comes after 14 days, "Later" and a copy each buy 14 more', () => {
  let time = Date.parse('2026-12-01T10:00:00Z');
  const storage = memory(), open = () => createDataSafety({ storage, now: () => time }), wait = days => { time += days * DAY; };
  assert.equal(open().isDue(), false); // nothing known yet
  open().created();
  wait(13.9); assert.equal(open().isDue(), false);
  open().watch(); // opening the page does not restart the count
  wait(0.1); assert.equal(open().isDue(), true);
  open().later(); assert.equal(open().isDue(), false);
  wait(13.9); assert.equal(open().isDue(), false);
  wait(0.1); assert.equal(open().isDue(), true);
  open().later(); open().copied();
  wait(13.9); assert.equal(open().isDue(), false);
  wait(0.1); assert.equal(open().isDue(), true);
  // A clock that was set ahead and back must not silence the reminder for years.
  storage.setItem(SAFETY_KEY, JSON.stringify({ createdAt: '2040-01-01T00:00:00Z', laterAt: '2040-01-01T00:00:00Z' }));
  open().watch(); wait(14); assert.equal(open().isDue(), true);
  storage.setItem(SAFETY_KEY, '{broken'); assert.equal(open().isDue(), false); open().watch(); wait(14); assert.equal(open().isDue(), true);
});

test('blocked storage and a refusing browser break nothing', async () => {
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const managers = [undefined, null, {}, { persist: async () => { throw new Error('no'); } }, { persist() { throw new Error('no'); } }, { persist: async () => false }];
  for (const manager of managers) {
    const safety = createDataSafety({ storage: blocked, manager });
    safety.watch(); safety.created(); safety.copied(); safety.later();
    assert.equal(safety.isDue(), false);
  }
  // Readable but full: "Later" still works for this visit.
  const full = createDataSafety({ storage: { getItem: () => JSON.stringify({ createdAt: ago(30) }), setItem() { throw new Error('quota'); } } });
  assert.equal(full.isDue(), true); full.later(); assert.equal(full.isDue(), false);
  await new Promise(resolve => setImmediate(resolve)); // an unhandled rejection would fail this test
});

test('creating a profile asks the browser once to keep the data', async () => {
  let calls = 0;
  const storage = { persist() { assert.equal(this, storage); calls++; return Promise.reject(new Error('refused')); } };
  await withApp(null, async app => {
    const finish = async () => {
      await app.click({ action: 'start' }); await app.submit('wizard-form', { name: 'A', wave: '' });
      await app.click({ action: 'picker-confirm' }); await app.submit('wizard-form'); await app.submit('wizard-form', { goal: 'later' });
    };
    assert.equal(calls, 0);
    await finish(); assert.equal(calls, 1);
    await finish(); assert.equal(calls, 1);
    assert.equal(app.save().profile.name, 'A');
    assert.doesNotMatch(app.storage.get('gc-planner:v1'), /createdAt|persistAsked/); // the save format is untouched
  }, { navigator: { storage } });
});

test('the overview shows the reminder with both ways out', async () => {
  const state = initialState();
  Object.assign(state.profile, { name: 'Tester', wave: 1000, levels: { thor: 50 } });
  const raw = serializeBackup(state), old = { stored: { [SAFETY_KEY]: JSON.stringify({ createdAt: ago(20) }) } };
  const reminder = /class="notice amber-note copy-reminder"[\s\S]*data-action="export">Download a copy<[\s\S]*data-action="copy-later">Later</;
  await withApp(raw, async app => {
    assert.match(app.page(), reminder);
    await app.click({ action: 'copy-later' });
    assert.doesNotMatch(app.page(), /copy-reminder/);
    assert.equal(app.storage.get('gc-planner:v1'), raw);
  }, old);
  await withApp(raw, async app => {
    assert.equal(JSON.parse(await app.downloaded(() => app.click({ action: 'export' }))).profile.name, 'Tester');
    assert.doesNotMatch(app.page(), /copy-reminder/);
    assert.ok(JSON.parse(app.storage.get(SAFETY_KEY)).copiedAt);
  }, old);
  // A save from before this feature starts counting now; the demo never reminds.
  await withApp(raw, async app => { assert.doesNotMatch(app.page(), /copy-reminder/); assert.ok(JSON.parse(app.storage.get(SAFETY_KEY)).createdAt); });
  await withApp(null, async app => { assert.doesNotMatch(app.page(), /copy-reminder/); }, old);
});
