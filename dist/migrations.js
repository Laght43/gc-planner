import { clone, validateState } from './core.js';
import { unitById, promotionById, supportsPromotion } from './catalog.js';
import { supportsEquipment } from './equipment.js';
import { supportsOrb, needsOrbUnlock } from './orbs.js';

const record = value => value && typeof value === 'object' && !Array.isArray(value);

// The catalog ships with the app, so a save may name units or promotions that a
// newer catalog no longer has. Such entries are skipped and reported; malformed
// values are left in place for validateState to reject.
function skipUnknown(state, catalog) {
  const notices = new Map();
  const report = notice => { notices.set(JSON.stringify(notice), notice); };
  const known = id => {
    if (unitById(catalog, id)) return true;
    report({ type: 'unit', id });
    return false;
  };
  const prune = (map, keep) => { if (record(map)) for (const id of Object.keys(map)) if (!keep(id, map[id])) delete map[id]; };
  function profile(p) {
    if (!record(p)) return;
    prune(p.levels, known);
    prune(p.promotions, (id, promotionId) => {
      if (!known(id)) return false;
      if (typeof promotionId !== 'string' || supportsPromotion(unitById(catalog, id)) && promotionById(unitById(catalog, id), promotionId)) return true;
      report({ type: 'promotion', id: promotionId, unitId: id });
      return false;
    });
    const wearable = supports => id => {
      if (!known(id)) return false;
      if (supports(unitById(catalog, id))) return true;
      report({ type: 'gear', id });
      return false;
    };
    prune(p.equipment, wearable(supportsEquipment));
    prune(p.orbs?.assignments, wearable(supportsOrb));
    prune(p.orbs?.unlocks, wearable(unit => supportsOrb(unit) && needsOrbUnlock(unit)));
  }
  function preset(p) {
    if (!record(p?.variants)) return;
    for (const [key, entries] of Object.entries(p.variants)) {
      if (!Array.isArray(entries)) continue;
      p.variants[key] = entries.filter(e => typeof e?.unitId !== 'string' || known(e.unitId));
      for (const e of p.variants[key]) {
        const unit = unitById(catalog, e?.unitId);
        if (!unit || typeof e.promotionId !== 'string' || supportsPromotion(unit) && promotionById(unit, e.promotionId)) continue;
        report({ type: 'promotion', id: e.promotionId, unitId: unit.id });
        e.promotionId = null;
      }
    }
  }
  profile(state.profile);
  if (Array.isArray(state.customPresets)) state.customPresets.forEach(preset);
  if (Array.isArray(state.snapshots)) for (const snapshot of state.snapshots) { profile(snapshot?.profile); preset(snapshot?.preset); }
  return [...notices.values()];
}

/**
 * The single path for startup, file restore and tab synchronization. Future
 * schema migrations go here, before unknown entries are skipped. The input is
 * never changed. Returns the validated state and what had to be skipped.
 */
export function prepareState(input, catalog, builtins = []) {
  const state = clone(input);
  const notices = record(state) ? skipUnknown(state, catalog) : [];
  return { state: validateState(state, catalog, builtins), notices };
}
