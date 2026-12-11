import { clone, validateState, migrateGlobalDh, numberValue } from './core.js';
import { migrateV1 } from './catalog.js';
import { migrateEquipmentState } from './equipment.js';
import { getLang } from './i18n.js';

export function syncCatalog(target, base) {
  if (!target?.units || !base?.units) return false;
  let changed = false;
  const deprecatedRemovals = ['death-worm'];
  for (const remId of deprecatedRemovals) {
    const idx = target.units.findIndex(u => u.id === remId);
    if (idx >= 0) {
      target.units.splice(idx, 1);
      changed = true;
    }
  }
  if (Array.isArray(target.categories) && Array.isArray(base.categories)) {
    for (const bc of base.categories) {
      const tc = target.categories.find(c => c.id === bc.id);
      if (!tc) {
        const bIdx = base.categories.findIndex(c => c.id === bc.id);
        const prevId = bIdx > 0 ? base.categories[bIdx - 1].id : null;
        const tIdx = prevId ? target.categories.findIndex(c => c.id === prevId) : -1;
        if (tIdx >= 0) target.categories.splice(tIdx + 1, 0, clone(bc));
        else target.categories.push(clone(bc));
        changed = true;
      } else {
        if (bc.id === 'castle-part' && tc.slotLimit === 4 && bc.slotLimit === 3) {
          tc.slotLimit = 3;
          changed = true;
        }
        if (bc.id === 'treasure' && tc.slotLimit === null && bc.slotLimit === 4) {
          tc.slotLimit = 4;
          tc.name = bc.name;
          changed = true;
        }
      }
    }
  }
  const names = new Set(target.units.map(u => u.name.trim().toLowerCase()));
  for (const bu of base.units) {
    const tu = target.units.find(u => u.id === bu.id);
    if (!tu) {
      if (!names.has(bu.name.trim().toLowerCase())) {
        target.units.push(clone(bu));
        names.add(bu.name.trim().toLowerCase());
        changed = true;
      }
    } else {
      if (bu.id.startsWith('altar-of-') && tu.kind === 'building' && bu.kind === 'altar') {
        tu.kind = 'altar';
        changed = true;
      }
      if (bu.kind === 'castle-base' && tu.kind === 'castle-part') {
        tu.kind = 'castle-base';
        changed = true;
      }
      if (bu.kind === 'treasure-weapon' && tu.kind === 'treasure') {
        tu.kind = 'treasure-weapon';
        changed = true;
      }
      if (['treasure', 'treasure-weapon', 'building', 'altar'].includes(bu.kind) && (tu.maxLevel === null || (bu.kind === 'altar' && tu.maxLevel === 21)) && bu.maxLevel !== null) {
        tu.maxLevel = bu.maxLevel;
        tu.notes = bu.notes;
        changed = true;
      }
      // Fill verified caps absent from older catalogs; preserve custom limits.
      if (['hero', 'tower', 'castle-part', 'castle-base'].includes(bu.kind) && bu.maxLevel !== null &&
          (tu.maxLevel == null || bu.kind === 'hero' && bu.maxLevel === 10000 && [21, 99].includes(tu.maxLevel))) {
        tu.maxLevel = bu.maxLevel;
        tu.notes = tu.notes.replaceAll('10,000+', '10,000').replaceAll('10 000+', '10 000');
        changed = true;
      }
      if (bu.kind === 'hero' && bu.maxLevel === 10000 && bu.currencyId === 'crystals' && [null, 'gold'].includes(tu.currencyId)) {
        tu.currencyId = 'crystals';
        changed = true;
      }
      if (bu.id === 'zeus' && tu.promotions.some(p => p.id === 'quick-charge')) {
        tu.promotions = clone(bu.promotions);
        changed = true;
      } else if (['hero', 'tower'].includes(tu.kind) && Array.isArray(bu.promotions)) {
        for (const bp of bu.promotions) {
          const existing = tu.promotions.find(p => p.id === bp.id);
          if (!existing) {
            tu.promotions.push(clone(bp));
            changed = true;
          } else if (bu.id === 'slinger' && bp.id === 'spear-slinger' && existing.name === 'Spear Slinger') {
            existing.name = bp.name;
            changed = true;
          }
        }
      }
    }
  }
  return changed;
}

const msg = (en, uk) => getLang() === 'uk' ? uk : en;
const ALIASES = { 'death-worm': 'worm', 'ice-sorcerer': 'ice-sorceress' };
const aliasOf = id => typeof id === 'string' && Object.hasOwn(ALIASES, id) ? ALIASES[id] : undefined;
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const migrationError = id => new Error(getLang() === 'uk'
  ? `Конфлікт старих записів ${id}. Оригінал збережено; узгодьте записи перед імпортом.`
  : `Conflicting legacy records for ${id}. The original is preserved; reconcile them before importing.`);

function migrateAliases(profile, presets, catalog, remember) {
  if (record(profile)) for (const [oldId, id] of Object.entries(ALIASES)) {
    if (record(profile.levels) && Object.hasOwn(profile.levels, oldId)) {
      const oldLevel = profile.levels[oldId], level = profile.levels[id];
      for (const value of [oldLevel, level]) if (value !== undefined) {
        if (value !== null && typeof value !== 'number') throw migrationError(oldId);
        numberValue(value, { nullable: true });
      }
      profile.levels[id] = level == null ? oldLevel : oldLevel == null ? level : Math.max(level, oldLevel);
      delete profile.levels[oldId];
      remember(msg(`Migrated ${oldId} → ${id}; duplicate levels retain the higher value.`, `Перенесено ${oldId} → ${id}; для повторних рівнів збережено більше значення.`));
    }
    for (const map of [profile.promotions, profile.orbs?.assignments, profile.orbs?.unlocks]) {
      if (!record(map) || !Object.hasOwn(map, oldId)) continue;
      if (Object.hasOwn(map, id) && map[id] !== map[oldId]) throw migrationError(oldId);
      map[id] = map[oldId]; delete map[oldId];
    }
    if (record(profile.equipment) && Object.hasOwn(profile.equipment, oldId)) {
      const old = profile.equipment[oldId], current = profile.equipment[id];
      if (current && JSON.stringify(current) !== JSON.stringify(old)) throw migrationError(oldId);
      profile.equipment[id] = old; delete profile.equipment[oldId];
    }
  }
  for (const preset of presets) {
    if (!record(preset?.variants)) continue;
    for (const [key, rows] of Object.entries(preset.variants)) {
      if (!Array.isArray(rows) || !rows.some(row => aliasOf(row?.unitId))) continue;
      // Preserve all original targets if alias folding combines two rows.
      preset.legacyVariants ??= clone(preset.variants);
      const result = [];
      for (const row of rows) {
        const id = aliasOf(row?.unitId) ?? row?.unitId;
        if (result.some(entry => entry.unitId === id)) {
          remember(msg(`Merged duplicate target ${id}; original targets retained in legacyVariants.`, `Об’єднано повторну ціль ${id}; початкові цілі збережено в legacyVariants.`));
          continue;
        }
        result.push(aliasOf(row?.unitId) ? { ...row, unitId: id } : row);
      }
      preset.variants[key] = result.map((row, index) => ({ ...row, priority: index + 1 }));
    }
  }
  if (Array.isArray(catalog?.units)) for (const [oldId, id] of Object.entries(ALIASES)) {
    const old = catalog.units.find(unit => unit.id === oldId);
    if (!old) continue;
    if (!catalog.units.some(unit => unit.id === id)) old.id = id;
    else catalog.units = catalog.units.filter(unit => unit.id !== oldId);
  }
}

// One pure preparation path for startup, file restore and tab synchronization.
// Nothing in the input or browser storage is changed before validation succeeds.
export function prepareState(input, defaultCatalog, builtins = []) {
  const state = input?.schemaVersion === 1 ? migrateV1(input, defaultCatalog) : clone(input);
  if (!state || state.schemaVersion !== 2) return validateState(state, builtins);
  const notes = new Set(Array.isArray(state.migrationNotes) ? state.migrationNotes : []);
  const remember = note => notes.add(note);
  migrateAliases(state.profile, Array.isArray(state.customPresets) ? state.customPresets : [], state.catalog, remember);
  // Snapshot catalogs keep their historical caps and labels. Only retired IDs
  // are folded so references remain valid; do not apply today's balance to them.
  for (const snapshot of Array.isArray(state.snapshots) ? state.snapshots : []) {
    migrateAliases(snapshot?.profile, [snapshot?.preset], snapshot?.catalog, remember);
  }
  migrateEquipmentState(state);
  migrateGlobalDh(state);
  syncCatalog(state.catalog, defaultCatalog);
  if (typeof state.activePreset === 'string' && state.activePreset &&
      ![...builtins, ...(state.customPresets ?? [])].some(p => p.id === state.activePreset)) {
    state.activePreset = state.customPresets?.[0]?.id ?? null;
    remember(msg('The selected legacy preset is unavailable; selected the first custom preset instead.', 'Обраний старий пресет недоступний; натомість обрано перший власний пресет.'));
  }
  if (notes.size) state.migrationNotes = [...notes];
  return validateState(state, builtins);
}
