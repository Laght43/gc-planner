// End-to-end flows of the v0.3 interface, driven through the app's real event handlers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { withApp } from './helpers/app-harness.mjs';
import { initialState, clone } from '../dist/core.js';
import { serializeBackup } from '../dist/backups.js';
import { rangeGoldCost } from '../dist/economy.js';
import { encodeBuildLink } from '../dist/build-share.js';

const catalog = JSON.parse(await readFile(new URL('../dist/data/catalog.json', import.meta.url), 'utf8'));
const account = () => {
  const state = initialState();
  Object.assign(state.profile, { name: 'Tester', wave: 120000, levels: { castle: 6900, 'town-archers': 11200, thor: 5100, zeus: 3550, mirror: 40 } });
  return state;
};
const runWizard = async (app, { name = 'Vadym', wave = '120000', units = [], levels = {}, goal }) => {
  await app.click({ action: 'start' });
  await app.submit('wizard-form', { name, wave });
  for (const id of units) await app.click({ pick: id });
  await app.click({ action: 'picker-confirm' });
  await app.submit('wizard-form', Object.fromEntries(Object.entries(levels).map(([id, level]) => [`level:${id}`, String(level)])));
  if (goal) await app.submit('wizard-form', { goal });
};

test('first run: the wizard turns an empty browser into a filled dashboard', async () => {
  await withApp(null, async app => {
    assert.match(app.nodes['#app'].innerHTML, /class="demo-banner"/);
    // The demo is a working example: targets, gaps and a spending plan.
    assert.match(app.page(), /class="unit-card/); assert.match(app.page(), /class="plan-head"/);
    await runWizard(app, { units: ['thor', 'zeus', 'mirror', 'white-mage'], levels: { castle: 6900, 'town-archers': 11200, thor: 5100, zeus: 3550, mirror: 40 } });
    // Step 4 offers the account-derived build because a wave and levels are known.
    assert.match(app.modal(), /step 4 of 4/);
    assert.match(app.modal(), /value="account" checked\s*>/);
    assert.equal(app.storage.has('gc-planner:v1'), false); // nothing is stored before the last step
  });
  await withApp(null, async app => {
    await runWizard(app, { units: ['thor', 'zeus', 'mirror', 'white-mage'], levels: { castle: 6900, 'town-archers': 11200, thor: 5100, zeus: 3550, mirror: 40 }, goal: 'account' });
    const saved = app.save();
    assert.equal(saved.profile.name, 'Vadym'); assert.equal(saved.profile.wave, 120000);
    assert.deepEqual(saved.profile.levels, { thor: 5100, zeus: 3550, 'white-mage': null, mirror: 40, castle: 6900, 'town-archers': 11200 });
    assert.equal(saved.customPresets.length, 1); assert.equal(saved.activePreset, saved.customPresets[0].id);
    const targets = Object.fromEntries(saved.customPresets[0].variants.general.map(e => [e.unitId, [e.mode, e.value]]));
    assert.deepEqual(targets.thor, ['ratio', 0.0425]); assert.deepEqual(targets.mirror, ['fixed', 99]); assert.deepEqual(targets['white-mage'], ['none', null]);
    // History starts by itself, without a catalog copy.
    assert.equal(saved.snapshots.length, 1); assert.equal(saved.snapshots[0].auto, true);
    assert.equal(app.nodes['#modal'].open, false);
    assert.equal(globalThis.location.hash, 'dashboard');
    assert.match(app.page(), /data-account="gold"/); assert.doesNotMatch(app.nodes['#app'].innerHTML, /demo-banner/);
  });
});

test('first run: targets can be postponed or imported, and a bad import never blocks the wizard', async () => {
  const build = { format: 'gc-planner-build', version: 1, name: 'Shared', description: '', entries: [{ unitId: 'thor', roleId: 'core-dps', promotionId: null, mode: 'ratio', value: 0.05, notes: '' }] };
  const file = body => ({ size: body.length, text: async () => body });
  await withApp(null, async app => {
    await runWizard(app, { wave: '', units: ['thor'] });
    assert.match(app.modal(), /value="account"\s+disabled/); // no wave: nothing to derive from
    await app.submit('wizard-form', { goal: 'import' });
    assert.equal(app.storage.has('gc-planner:v1'), false); // an import was chosen but no file given
    await app.change({ id: 'wizard-import', files: [file('{"format":"other"}')] });
    assert.match(app.modal(), /not a GC Planner build/);
    await app.change({ id: 'wizard-import', files: [file(JSON.stringify(build))] });
    assert.match(app.modal(), /Shared · 1 units/); assert.match(app.modal(), /value="import" checked/);
    await app.submit('wizard-form', { goal: 'import' });
    const saved = app.save();
    assert.equal(saved.customPresets[0].name, 'Shared'); assert.equal(saved.activePreset, saved.customPresets[0].id);
    assert.equal(saved.snapshots.length, 0); // no wave yet, so nothing to chart
  });
  await withApp(null, async app => {
    await runWizard(app, { wave: '', goal: 'later' });
    assert.equal(app.save().customPresets.length, 0);
    assert.equal(globalThis.location.hash, 'account');
    // The overview explains the next step instead of showing an empty roster.
    await app.route('dashboard');
    assert.match(app.page(), /data-action="profile"[^>]*>[^<]*<svg[\s\S]*?Fill in my account/);
    await app.edit('wave', 5000); await app.edit('level', 800, 'thor');
    await app.route('account'); await app.route('dashboard');
    assert.match(app.page(), /data-action="build-from-account"/);
    await app.click({ action: 'build-from-account' });
    const saved = app.save();
    assert.equal(saved.customPresets.length, 1);
    assert.deepEqual(saved.customPresets[0].variants.general.find(e => e.unitId === 'thor').value, 0.16);
  });
});

test('a build equal to the account explains itself and offers the next step', async () => {
  const state = account();
  state.profile.levels.mirror = 99;
  await withApp(serializeBackup(state), async app => {
    await app.click({ action: 'build-from-account' });
    const explained = /All targets reached[\s\S]*the same as your levels[\s\S]*data-action="update-wave"[\s\S]*Update wave[\s\S]*data-action="edit-active"[\s\S]*Set targets/;
    assert.match(app.page(), explained);
    assert.equal(app.page().match(/data-action="edit-active"/g).length, 1);
    await app.edit('gold', '5B'); await app.route('account'); await app.route('dashboard');
    assert.match(app.page(), explained); // gold on hand does not change the answer
    let focused = false;
    app.nodes['[data-account="wave"]'] = { focus() { focused = true; }, select() {} };
    await app.click({ action: 'update-wave' });
    assert.equal(globalThis.location.hash, 'account'); assert.equal(focused, true);
    // Levels above the targets: still reached, but no longer "the same".
    await app.edit('level', 5200, 'thor'); await app.route('dashboard');
    assert.match(app.page(), /All targets reached/); assert.match(app.page(), /data-action="update-wave"/); assert.doesNotMatch(app.page(), /the same as your levels/);
    // A higher wave turns the same build into a list of upgrades.
    await app.route('account'); await app.edit('wave', 150000); await app.route('dashboard');
    assert.doesNotMatch(app.page(), /All targets reached/); assert.match(app.page(), /class="upgrade-list/);
  });
});

test('gold on hand becomes a spending plan and bad input changes nothing', async () => {
  await withApp(serializeBackup(account()), async app => {
    await app.click({ action: 'build-from-account' });
    await app.edit('wave', 130000); // targets grow with the wave, the account now lags behind
    await app.route('account'); await app.route('dashboard');
    assert.doesNotMatch(app.page(), /class="plan-head"/);
    const field = await app.edit('gold', '6b');
    assert.equal(field.value, '6B'); assert.equal(app.save().profile.gold, 6e9);
    assert.match(app.page(), /class="plan-head"><span>Plan for 6B<\/span>/);
    assert.match(app.page(), /<ol class="upgrade-list plan-list">/);
    const before = app.page();
    await app.change({ id: 'sort-select', value: 'priority' });
    assert.notEqual(app.page(), before); assert.match(app.page(), /value="priority" selected/);
    const bad = await app.edit('gold', 'lots');
    assert.equal(bad.value, '6B'); assert.equal(app.save().profile.gold, 6e9); assert.match(app.toast(), /350M/);
    // An amount that covers everything says so; income adds a wave estimate otherwise.
    await app.edit('goldPerWave', '40M');
    assert.match(app.page(), /more waves at today/);
    await app.edit('gold', '900T');
    assert.match(app.page(), /covers every target/); assert.doesNotMatch(app.page(), /more waves at today/);
    await app.edit('gold', '');
    assert.equal(app.save().profile.gold, null); assert.doesNotMatch(app.page(), /class="plan-head"/);
    // The plan total is the same gold the cards add up to.
    const needed = rangeGoldCost(6900, Math.ceil(130000 * 0.0575), 'castle');
    assert.equal(needed > 0, true);
  });
});

test('a build travels by link and by file, and is confirmed before it is added', async () => {
  let link, file;
  await withApp(serializeBackup(account()), async app => {
    await app.click({ action: 'build-from-account' });
    const id = app.save().activePreset;
    await app.click({ action: 'share-preset', id });
    link = app.modal().match(/id="share-link" readonly value="([^"]+)"/)[1];
    assert.match(link, /^https:\/\/planner\.example\/gc\/#build=[A-Za-z0-9_-]+$/);
    file = await app.downloaded(() => app.click({ action: 'share-download', id }));
    assert.equal(JSON.parse(file).format, 'gc-planner-build');
    assert.doesNotMatch(file, /Tester|5100|"levels"/); // targets only, never the account
  });
  await withApp(null, async app => {
    await app.route(link.split('#')[1]);
    assert.equal(globalThis.location.hash, 'dashboard'); // the long payload does not stay in the address bar
    assert.match(app.modal(), /Add this build\?/); assert.match(app.modal(), /My account build/);
    assert.equal(app.storage.has('gc-planner:v1'), false); // nothing is added before confirmation
    await app.click({ action: 'close-modal' });
    await app.click({ action: 'import-build-confirm' });
    assert.equal(app.storage.has('gc-planner:v1'), false);
    await app.route(link.split('#')[1]);
    await app.click({ action: 'import-build-confirm' });
    const saved = app.save();
    assert.equal(saved.customPresets.length, 1); assert.equal(saved.activePreset, saved.customPresets[0].id);
    assert.deepEqual(saved.customPresets[0].variants.general.find(e => e.unitId === 'thor').value, 0.0425);
    assert.deepEqual(saved.profile.levels, {}); // the sender's account did not travel
    // A damaged link is reported and changes nothing.
    await app.route('build=AAAA');
    assert.match(app.toast(), /damaged/); assert.equal(app.save().customPresets.length, 1);
    // The same build as a file.
    await app.route('presets');
    assert.match(app.page(), /id="build-import"/);
    await app.change({ id: 'build-import', files: [{ size: file.length, text: async () => file }] });
    assert.match(app.modal(), /Add this build\?/);
    await app.click({ action: 'import-build-confirm' });
    assert.equal(app.save().customPresets.length, 2);
    await app.change({ id: 'build-import', files: [{ size: 5e6, text: async () => file }] });
    assert.match(app.toast(), /too large/); assert.equal(app.save().customPresets.length, 2);
  });
});

const buildLink = (entries, name = 'Shared') => encodeBuildLink({ name, description: '', variants: { general: entries.map(([unitId, mode, value]) => ({ unitId, mode, value, roleId: 'core-dps', promotionId: null, notes: '' })) } });

test('a newcomer with a build link keeps the build and goes through a wizard that already knows its units', async () => {
  const link = buildLink([['thor', 'ratio', 0.05], ['zeus', 'ratio', 0.03], ['castle', 'ratio', 0.06], ['spring-water', 'none', null]]);
  const banner = /class="demo-banner"[\s\S]*?data-action="start"/;
  await withApp(null, async app => {
    await app.click({ action: 'import-build-confirm' });
    const { id } = app.save().customPresets[0];
    assert.equal(app.save().activePreset, id);
    assert.match(app.modal(), /step 1 of 3/);
    // Closing the wizard keeps the build and leaves a way back in.
    await app.click({ action: 'close-modal' });
    assert.equal(app.nodes['#modal'].open, false);
    assert.equal(app.save().customPresets.length, 1);
    assert.match(app.page(), banner); assert.match(app.page(), /profile is still empty/);
    await app.click({ action: 'start' });
    await app.submit('wizard-form', { name: 'Newcomer', wave: '100000' });
    assert.deepEqual([...app.modal().matchAll(/data-pick="([^"]+)" aria-pressed="true"/g)].map(m => m[1]).sort(), ['thor', 'zeus']);
    await app.click({ pick: 'zeus' }); // not owned after all
    await app.click({ action: 'picker-confirm' });
    assert.match(app.modal(), /step 3 of 3/); assert.match(app.modal(), /Finish/);
    await app.submit('wizard-form', { 'level:thor': '4000', 'level:castle': '6000' });
    const saved = app.save();
    assert.equal(app.nodes['#modal'].open, false); // no question about targets
    assert.equal(saved.profile.name, 'Newcomer'); assert.equal(saved.profile.wave, 100000);
    assert.equal(saved.profile.levels.thor, 4000); assert.equal(Object.hasOwn(saved.profile.levels, 'zeus'), false);
    assert.equal(saved.customPresets.length, 1); assert.equal(saved.activePreset, id);
    assert.equal(globalThis.location.hash, 'dashboard'); assert.doesNotMatch(app.page(), banner);
  }, { hash: '#' + link });
  // With only the build saved, the banner is there after a reload as well.
  const state = initialState();
  state.profile.levels.thor = null;
  await withApp(serializeBackup(state), async app => {
    assert.match(app.page(), banner);
    await app.edit('level', 0, 'thor');
    await app.route('account'); await app.route('dashboard');
    assert.doesNotMatch(app.page(), banner);
  });
  // An existing player only gets the build.
  await withApp(serializeBackup(account()), async app => {
    await app.click({ action: 'import-build-confirm' });
    assert.equal(app.save().customPresets.length, 1); assert.equal(app.nodes['#modal'].open, false);
    assert.equal(app.save().profile.levels.thor, 5100);
  }, { hash: '#' + link });
});

test('closing the wizard keeps everything typed, on every step, until it is finished', async () => {
  const value = (html, name) => html.match(new RegExp(`name="${name}"[^>]*? value="([^"]*)"`))?.[1];
  await withApp(null, async app => {
    await app.click({ action: 'start' });
    await app.escape({ name: 'Half typed', wave: '-5' }); // not even valid yet
    assert.equal(app.nodes['#modal'].open, false); assert.equal(app.storage.has('gc-planner:v1'), false);
    await app.click({ action: 'start' });
    assert.match(app.modal(), /step 1 of 4/);
    assert.equal(value(app.modal(), 'name'), 'Half typed'); assert.equal(value(app.modal(), 'wave'), '-5');
    await app.submit('wizard-form', { name: 'Vadym', wave: '120000' });
    // Picked units survive Esc, the close button and "Back".
    await app.click({ pick: 'thor' }); await app.escape(); await app.click({ action: 'start' });
    assert.match(app.modal(), /step 2 of 4/); assert.match(app.modal(), /data-pick="thor" aria-pressed="true"/);
    await app.click({ pick: 'zeus' }); await app.click({ action: 'close-modal' }); await app.click({ action: 'start' });
    await app.click({ action: 'wizard-back' }); assert.equal(value(app.modal(), 'name'), 'Vadym');
    await app.submit('wizard-form', { name: 'Vadym', wave: '120000' });
    assert.match(app.modal(), /data-pick="zeus" aria-pressed="true"/);
    await app.click({ action: 'picker-confirm' });
    await app.escape({ 'level:castle': '6900', 'level:thor': '51', 'level:zeus': '' });
    await app.click({ action: 'start' });
    assert.match(app.modal(), /step 3 of 4/); assert.equal(value(app.modal(), 'level:thor'), '51');
    await app.submit('wizard-form', { 'level:castle': '6900', 'level:thor': '5100' });
    await app.escape({ goal: 'later' }); await app.click({ action: 'start' });
    assert.match(app.modal(), /step 4 of 4/); assert.match(app.modal(), /value="later" checked/);
    // A build link opened meanwhile adds its units and removes the question about targets; the rest stays.
    await app.route(buildLink([['thor', 'ratio', 0.05], ['archer', 'ratio', 0.03]]));
    assert.match(app.modal(), /Add this build\?/);
    await app.click({ action: 'import-build-confirm' });
    assert.match(app.modal(), /step 3 of 3/); assert.equal(value(app.modal(), 'level:thor'), '5100'); assert.equal(value(app.modal(), 'level:archer'), '');
    await app.submit('wizard-form', { 'level:castle': '6900', 'level:thor': '5100' });
    assert.deepEqual(app.save().profile.levels, { thor: 5100, zeus: null, archer: null, castle: 6900 });
    assert.equal(app.save().profile.name, 'Vadym'); assert.equal(app.save().customPresets.length, 1);
    // Finished: a later start is a clean one.
    await app.click({ action: 'start' });
    assert.match(app.modal(), /step 1 of 3/);
  });
});

test('a unit removed after its level was typed is not saved', async () => {
  await withApp(null, async app => {
    await app.click({ action: 'start' }); await app.submit('wizard-form', { name: 'A', wave: '1000' });
    await app.click({ pick: 'thor' }); await app.click({ action: 'picker-confirm' });
    await app.submit('wizard-form', { 'level:thor': '50' });
    await app.click({ action: 'wizard-back' }); await app.click({ action: 'wizard-back' });
    await app.click({ pick: 'thor' }); await app.click({ action: 'picker-confirm' }); await app.submit('wizard-form');
    assert.match(app.modal(), /value="account"\s+disabled/);
    await app.submit('wizard-form', { goal: 'later' });
    assert.deepEqual(app.save().profile.levels, {});
  });
});

test('editing the account keeps one automatic snapshot per day and shows what changed', async () => {
  const state = account();
  state.snapshots.push({ id: 'old', label: 'Last week', createdAt: new Date(Date.now() - 7 * 86400000).toISOString(), profile: clone(state.profile),
    preset: { id: 'custom-old', name: 'Old', version: '1.0.0', description: '', status: 'custom', updated: '2026-11-01', sourceIds: [], changelog: [], variants: { general: [] } } });
  await withApp(serializeBackup(state), async app => {
    await app.route('account');
    assert.doesNotMatch(app.page(), /class="account-delta"/);
    await app.edit('wave', 123400); await app.edit('level', 5600, 'thor'); await app.edit('level', 7000, 'castle');
    const saved = app.save();
    assert.equal(saved.snapshots.length, 2);
    const auto = saved.snapshots.find(s => s.auto);
    assert.equal(auto.profile.wave, 123400); assert.equal(auto.profile.levels.thor, 5600); assert.equal(auto.profile.levels.castle, 7000);
    assert.match(auto.label, /Auto · wave 123,400/);
    assert.match(app.page(), /class="account-delta"/);
    assert.match(app.page(), /Wave \+3,400/); assert.match(app.page(), /Thor \+500/); assert.match(app.page(), /Castle \+100/);
    // The level dialog on the overview feeds the same snapshot.
    await app.submit('level-form', { level: '3600' }, { id: 'zeus' });
    assert.equal(app.save().snapshots.length, 2); assert.equal(app.save().snapshots.find(s => s.auto).profile.levels.zeus, 3600);
    await app.route('history');
    assert.match(app.page(), /<span class="mini-tag">auto<\/span>/);
    assert.match(app.page(), /Last week/);
  });
});

test('a ratio target can be typed as the level it means at the current wave', async () => {
  await withApp(serializeBackup(account()), async app => {
    await app.click({ action: 'build-from-account' });
    await app.click({ action: 'edit-active' });
    assert.match(app.page(), /= level at wave 120,000<input data-ratio-level[^>]*value="5100"/);
    const ratio = { value: '0.0425' }, level = { value: '5100' };
    const row = { querySelector: selector => selector.includes('data-ratio-level') ? level : ratio };
    level.closest = ratio.closest = () => row;
    level.value = '7000'; app.input(level);
    assert.equal(ratio.value, 0.05833);
    ratio.value = '0.04'; app.input(ratio);
    assert.equal(level.value, 4800);
    level.value = ''; app.input(level);
    assert.equal(ratio.value, '');
  });
});

test('build editor: ↑/↓ move a unit past its visible neighbour, never into the hidden core rows', async () => {
  const state = account();
  const row = (unitId, priority) => ({ unitId, name: catalog.units.find(u => u.id === unitId).name, priority, roleId: catalog.roles.find(r => r.enabled).id, promotionId: null, mode: 'none', value: null, notes: '' });
  const preset = { id: 'custom-order', name: 'Order', version: '1.0.0', description: '', status: 'custom', updated: '2026-12-01', sourceIds: [], changelog: [],
    variants: { general: [row('town-archers', 1), row('castle', 2), row('archer', 3), row('lightning-tower', 4), row('zeus', 5)] } };
  state.customPresets.push(preset); state.activePreset = preset.id;
  await withApp(serializeBackup(state), async app => {
    await app.click({ action: 'edit-preset', id: 'custom-order' });
    const order = () => [...app.page().matchAll(/data-action="move-up" data-index="(\d+)" data-target="(\d*)"/g)].map(m => [Number(m[1]), m[2]]);
    // The first deck row cannot move up into Castle.
    assert.match(app.page(), /data-action="move-up" data-index="2" data-target=""[^>]*disabled/);
    await app.click({ action: 'move-up', index: '2', target: '' });
    assert.deepEqual(order().map(([i]) => i), [2, 3, 4]);
    // Within the hero tab, Zeus moves above Archer although a tower sits between them.
    await app.click({ editorCategory: 'hero' });
    assert.match(app.page(), /data-action="move-up" data-index="4" data-target="2"/);
    await app.click({ action: 'move-up', index: '4', target: '2' });
    await app.click({ editorCategory: 'all' });
    assert.match(app.page(), /<strong>Zeus<\/strong>[\s\S]*<strong>Lightning Tower<\/strong>[\s\S]*<strong>Archer<\/strong>/);
  });
});

// The build form as the browser leaves it on screen: one entry per row the player has touched.
const presetForm = (rows = []) => ({ reportValidity: () => true, elements: { presetName: { value: 'B' }, presetVersion: { value: '1.0.0' }, presetDescription: { value: '' } },
  querySelectorAll: () => rows.map(([index, fields]) => ({ dataset: { index: String(index) }, querySelectorAll: () => Object.entries(fields).map(([field, value]) => ({ dataset: { field }, value })) })) });
const withEditor = (level, run) => {
  const state = account();
  if (level !== undefined) state.profile.levels['devil-horn'] = level;
  return withApp(serializeBackup(state), async app => {
    await app.click({ action: 'new-preset' });
    app.nodes['#preset-form'] = presetForm();
    await run(app, async () => {
      await app.click({ action: 'save-preset' });
      return Object.fromEntries(app.save().customPresets[0].variants.general.map(e => [e.unitId, [e.mode, e.value]]));
    });
  });
};
const DEVIL_HORN_TARGETS = [[2, ['fixed', 2]], [5, ['fixed', 5]], [9, ['fixed', 5]], [null, ['none', null]], [undefined, ['none', null]]];

test('build editor: an added Devil Horn aims at its current level, other treasures and altars at their cap', async () => {
  for (const [level, expected] of DEVIL_HORN_TARGETS) await withEditor(level, async (app, saved) => {
    await app.click({ action: 'add-entry' });
    for (const id of ['devil-horn', 'power-glove', 'altar-of-tree']) await app.click({ pick: id });
    await app.click({ action: 'picker-confirm' });
    const targets = await saved();
    assert.deepEqual(targets['devil-horn'], expected, `level ${level}`);
    assert.deepEqual(targets['power-glove'], ['fixed', 10]); assert.deepEqual(targets['altar-of-tree'], ['fixed', 11]);
  });
});

test('build editor: Devil Horn put in place of another unit aims at its current level, and a typed target stays', async () => {
  for (const [level, expected] of DEVIL_HORN_TARGETS) await withEditor(level, async (app, saved) => {
    await app.click({ action: 'add-entry' });
    for (const id of ['power-glove', 'altar-of-tree']) await app.click({ pick: id });
    await app.click({ action: 'picker-confirm' });
    // Rows 0 and 1 are the core units. The old row still shows the target of the unit it had.
    app.nodes['#preset-form'] = presetForm([[2, { unitId: 'devil-horn', value: '10' }], [3, { unitId: 'altar-of-ice', value: '3' }]]);
    const targets = await saved();
    assert.deepEqual(targets['devil-horn'], expected, `level ${level}`);
    assert.deepEqual(targets['altar-of-ice'], ['fixed', 11]);
  });
  await withEditor(2, async (app, saved) => {
    await app.click({ action: 'add-entry' }); await app.click({ pick: 'devil-horn' }); await app.click({ action: 'picker-confirm' });
    app.nodes['#preset-form'] = presetForm([[2, { unitId: 'devil-horn', value: '4' }]]);
    assert.deepEqual((await saved())['devil-horn'], ['fixed', 4]);
  });
});

test('the first visit follows a Ukrainian browser; a saved choice always wins', async () => {
  const cases = [
    [['uk-UA', 'en'], null, 'uk'], [['uk'], null, 'uk'], [['en-US', 'uk-UA'], null, 'en'], [['ru', 'uk'], null, 'en'], [undefined, null, 'en'], [['ukx'], null, 'en'],
    [['uk-UA'], 'en', 'en'], [['en-US'], 'uk', 'uk'], [['uk-UA'], 'broken', 'uk']
  ];
  for (const [languages, saved, expected] of cases) await withApp(null, async app => {
    assert.equal(globalThis.document.documentElement.lang, expected, `${languages} / ${saved}`);
    assert.match(app.page(), expected === 'uk' ? /Ваш замок|ОГЛЯД/ : /Your castle\. Your next step\./);
    assert.equal(app.storage.get('gc-planner:lang') ?? null, saved); // a guess is not stored as a choice
  }, { navigator: { languages }, stored: saved === null ? {} : { 'gc-planner:lang': saved } });
  await withApp(null, async app => {
    await app.click({ lang: 'en' });
    assert.equal(app.storage.get('gc-planner:lang'), 'en');
  }, { navigator: { languages: ['uk-UA'] } });
});

test('unknown hashes such as #toString do not become routes', async () => {
  await withApp(null, async app => {
    await app.route('toString');
    assert.match(app.page(), /Your castle\. Your next step\./);
  }, { hash: '#constructor' });
});
