import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { newProfile, validateProfile } from '../dist/core.js';
import { validateEquipment, migrateEquipmentState } from '../dist/equipment.js';
import { createEquipmentEditor } from '../dist/equipment-ui.js';
import { RUNES, RUNE_SOURCE, KNOWN_UNIT_WEAPONS, runeById, deckRuneConflicts, missingGrantRune, runeInactive } from '../dist/runes.js';
const catalog = JSON.parse(await readFile(new URL('../dist/data/catalog.json', import.meta.url), 'utf8'));
const unit = id => catalog.units.find(u => u.id === id);
const r = (id, value) => ({ runeId: `rune-${id}`, value });
const item = (runes, rarity = 'S') => ({ rarity, level: null, lines: [], runes });
const validate = (unitId, weapon, accessory = null, unlocked = false) => validateEquipment({ [unitId]: { unlocked, weapon, accessory } }, catalog);

test('rune registry: 54 owner-supplied runes with stable unique IDs, dungeons and limits', () => {
  assert.equal(RUNES.length, 54);
  assert.equal(new Set(RUNES.map(x => x.id)).size, RUNES.length);
  assert.deepEqual(['beginner', 'intermediate', 'expert'].map(d => RUNES.filter(x => x.dungeon === d).length), [20, 16, 18]);
  assert(RUNES.every(x => x.source === RUNE_SOURCE && x.en && x.uk));
  for (const x of RUNES.filter(x => x.target)) {
    assert(unit(x.target), `${x.target} exists in catalog`);
    assert.equal(KNOWN_UNIT_WEAPONS[x.target], x.weaponType);
    assert.equal(x.limit, 'unit');
  }
  assert.equal(runeById('rune-bonus-exp').limit, 'deck');
  assert.equal(runeById('rune-own-bonus-gold').limit, null);
});

test('rune values follow ranges, integer units and fixed values', () => {
  validate('archer', item([r('boss-damage', 15), r('fire-damage', 7.5)]));
  validate('archer', item([r('skill-damage', 1), r('gold-per-hit', 30)]));
  validate('voodoo', item([r('poison-cloud-dot-duration', -2), r('poison-dart', 2)]));
  for (const bad of [r('boss-damage', 16), r('boss-damage', 0), r('gold-per-hit', 1.5), r('skill-damage', 2), r('poison-power', 2),
    r('ice-meteor', 1), r('poison-cloud-dot-duration', 0), r('skill-duration', 0.3), { runeId: 'rune-missing', value: 1 }, { ...r('mp-cost', 5), extra: 1 }])
    assert.throws(() => validate(bad.runeId === 'rune-poison-cloud-dot-duration' ? 'voodoo' : bad.runeId === 'rune-ice-meteor' ? 'fire-mage' : 'archer', item([bad])), bad.runeId);
  assert.throws(() => validate('archer', item([r('mp-cost', 5), r('mp-cost', 5), r('mp-cost', 5)])));
  validate('fire-mage', item([r('ice-meteor', true)]));
});

test('unit runes: weapon slot only, matching weapon type, one per unit, inactive on other units', () => {
  validate('voodoo', item([r('poison-dart', 1)]));
  assert.throws(() => validate('voodoo', null, item([r('poison-dart', 1)])));
  assert.throws(() => validate('voodoo', item([r('tornado', 1)])), 'staff rune on a sword unit');
  assert.throws(() => validate('voodoo', item([r('poison-dart', 1), r('poison-dart', 2)])));
  // A sword with Voodoo's rune can be worn by another unit with an unrecorded weapon type; it just does nothing there.
  validate('knight', item([r('poison-dart', 1)]));
  assert.equal(runeInactive(runeById('rune-poison-dart'), unit('knight')), true);
  assert.equal(runeInactive(runeById('rune-poison-dart'), unit('voodoo')), false);
  assert.throws(() => validate('voodoo', item([r('skill-damage', 1)]), item([r('skill-damage', 1)])), 'deck rune twice on one unit');
});

test('towers and Town Archers need the matching rune above S, unless runes are unrecorded', () => {
  for (const rarity of ['B', 'A', 'S']) validate('cannon', item([], rarity), null, true);
  for (const rarity of ['L', 'E', 'U']) {
    assert.throws(() => validate('cannon', item([], rarity), null, true));
    validate('cannon', item([r('equip-towers', true)], rarity), null, true);
    assert.throws(() => validate('cannon', item([r('equip-town-archers', true)], rarity), null, true));
    validate('town-archers', item([r('equip-town-archers', true)], rarity), item([r('equip-town-archers', true)], rarity), true);
    validate('cannon', { rarity, level: null, lines: [] }, null, true); // legacy record: runes unknown
  }
  assert.throws(() => validate('voodoo', item([r('equip-town-archers', true)])), 'TA rune needs a bow or accessory');
  validate('voodoo', null, item([r('equip-town-archers', true)]));
  assert.equal(missingGrantRune(item([], 'E'), unit('town-archers')), true);
  assert.equal(missingGrantRune(item([], 'E'), unit('voodoo')), false);
});

test('deck conflicts count only units of the given build', () => {
  const equipment = { archer: { unlocked: false, weapon: item([r('skill-cooldown', 1)]), accessory: null },
    hunter: { unlocked: false, weapon: null, accessory: item([r('skill-cooldown', 1), r('damage-percent', 5)]) },
    elf: { unlocked: false, weapon: item([r('damage-percent', 5)]), accessory: null } };
  assert.deepEqual(deckRuneConflicts(equipment, ['archer', 'hunter', 'elf']), [{ runeId: 'rune-skill-cooldown', unitIds: ['archer', 'hunter'] }]);
  assert.deepEqual(deckRuneConflicts(equipment, ['archer', 'elf']), []);
  validateEquipment(equipment, catalog);
});

test('old saves without runes stay valid and unchanged', () => {
  const p = newProfile();
  p.equipment.archer = { unlocked: false, weapon: { rarity: 'L', level: 3, lines: [] }, accessory: null };
  validateProfile(p, catalog);
  const state = migrateEquipmentState({ profile: structuredClone(p), snapshots: [] });
  assert.equal(Object.hasOwn(state.profile.equipment.archer.weapon, 'runes'), false);
});

test('editor records runes, blocks deck duplicates in the active build and missing tower runes', () => {
  const previousDocument = globalThis.document, previousFormData = globalThis.FormData;
  const fields = new Map();
  globalThis.document = { querySelector: () => ({}) }; globalThis.FormData = class { get(k) { return fields.get(k) ?? null; } };
  try {
    const p = newProfile();
    p.equipment.hunter = { unlocked: false, weapon: item([r('skill-cooldown', 1)]), accessory: null };
    let deck = ['archer', 'hunter'];
    const editor = createEquipmentEditor({ getCatalog: () => catalog, getProfile: () => p, getDeckUnitIds: () => deck, escape: String,
      onSave: (id, loadout) => { p.equipment[id] = loadout; } });
    editor.open('archer');
    fields.set('weapon:rarity', 'S');
    editor.action('equipment-add-item', { dataset: { slot: 'weapon' } });
    assert.match(editor.render(), /Add rune|Додати руну/);
    editor.action('equipment-add-rune', { dataset: { slot: 'weapon' } });
    fields.set('weapon:rune:0', 'rune-skill-cooldown');
    editor.change({ target: { hasAttribute: () => true } });
    assert.equal(editor.save(), false);
    assert.match(editor.render(), /Hunter/);
    deck = ['archer'];
    assert.equal(editor.save(), true);
    assert.deepEqual(p.equipment.archer.weapon.runes, [r('skill-cooldown', 1)]);

    editor.open('cannon');
    fields.clear(); fields.set('unlocked', 'on'); fields.set('weapon:rarity', 'E');
    editor.action('equipment-add-item', { dataset: { slot: 'weapon' } });
    editor.change({ target: { hasAttribute: () => true } });
    assert.equal(editor.save(), false);
    editor.action('equipment-add-rune', { dataset: { slot: 'weapon' } });
    fields.set('weapon:rune:0', 'rune-equip-towers');
    editor.change({ target: { hasAttribute: () => true } });
    assert.equal(editor.save(), true);
    assert.deepEqual(p.equipment.cannon.weapon.runes, [r('equip-towers', true)]);
  } finally { if (previousDocument === undefined) delete globalThis.document; else globalThis.document = previousDocument; globalThis.FormData = previousFormData; }
});
