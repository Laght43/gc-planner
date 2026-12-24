// The unit picker is shared by the wizard, the account page and the build editor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createPicker } from '../dist/picker-ui.js';
import { withApp } from './helpers/app-harness.mjs';

const catalog = JSON.parse(await readFile(new URL('../dist/data/catalog.json', import.meta.url), 'utf8'));

// Tiles and groups as the browser would hold them after the picker's HTML is inserted.
function withPicker(run) {
  const previous = globalThis.document;
  const units = catalog.units.filter(u => u.enabled);
  const tiles = units.map(u => { const note = { textContent: '', hidden: true }; return { dataset: { pick: u.id }, hidden: false, note, querySelector: () => note }; });
  globalThis.document = { querySelector: () => null, querySelectorAll: selector => selector === '[data-pick]' ? tiles : [] };
  try {
    const picker = createPicker({ getCatalog: () => catalog, escape: String, icon: () => '', toast() {} });
    picker.open({ units, confirmLabel: 'Add' });
    const found = query => { picker.setSearch(query); return Object.fromEntries(tiles.filter(t => !t.hidden).map(t => [t.dataset.pick, t.note.hidden ? '' : t.note.textContent])); };
    run({ picker, found });
  } finally { globalThis.document = previous; }
}

test('search finds base units by their promotions and names the promotion', () => {
  withPicker(({ picker, found }) => {
    assert.deepEqual(found('dark lightning'), { archer: 'Dark Lightning Archer', 'lightning-mage': 'Dark Lightning Wizard, Dark Lightning Sorcerer' });
    assert.deepEqual(found('  PURE '), { 'white-mage': 'Pure Wizard, Pure Sorcerer' });
    // A unit found by its own name needs no explanation, although its promotions match too.
    assert.deepEqual(found('zeus'), { zeus: '' });
    // The base unit is what gets selected, and it stays selected while the search changes.
    found('pure'); picker.toggle('white-mage');
    assert.deepEqual(picker.selected(), ['white-mage']);
    assert.deepEqual(Object.values(found('')).filter(Boolean), []);
    assert.deepEqual(picker.selected(), ['white-mage']);
    // Changing the category redraws the dialog with the search still applied.
    found('dark lightning'); picker.setCategory('hero');
    assert.match(picker.body(), /data-pick="archer"[^>]*aria-pressed="false" >[\s\S]*?<small data-pick-note >Dark Lightning Archer<\/small>/);
    assert.match(picker.body(), /data-pick="zeus"[^>]* hidden>/);
  });
});

test('the wizard, the account and the build editor use the same search', async () => {
  await withApp(null, async app => {
    const search = async () => { app.input({ id: 'picker-search', value: 'dark lightning' }); await app.click({ pickCategory: 'hero' }); return app.modal(); };
    const hit = /<small data-pick-note >Dark Lightning Archer<\/small>/;
    await app.click({ action: 'start' }); await app.submit('wizard-form', { name: 'A', wave: '100' });
    assert.match(await search(), hit);
    await app.click({ action: 'picker-confirm' }); await app.submit('wizard-form'); await app.submit('wizard-form', { goal: 'later' });
    await app.click({ action: 'account-add' });
    assert.match(await search(), hit);
    await app.click({ action: 'close-modal' });
    await app.click({ action: 'new-preset' });
    app.nodes['#preset-form'] = { elements: { presetName: { value: 'B' }, presetVersion: { value: '1' }, presetDescription: { value: '' } }, querySelectorAll: () => [] };
    await app.click({ action: 'add-entry' });
    assert.match(await search(), hit);
  });
});
