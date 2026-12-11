import { validateCatalog, validateEntryReference, validateDeck, unitById, promotionById, supportsPromotion, supportsLevel, minLevel, levelLimit } from './catalog.js';
import { getLang, ui } from './i18n.js';
import { validateEquipment } from './equipment.js';
import { validateOrbState } from './orbs.js';

export const SCHEMA_VERSION = 2;
// Input safety bound, not a claim about any unit's in-game level cap.
export const MAX_LEVEL = 1_000_000_000;
export const MODES = ['ratio', 'fixed', 'none', 'optional'];
export const clone = value => structuredClone(value);
const msg = (en, uk) => getLang() === 'uk' ? uk : en;

export function numberValue(value, { integer = true, min = 0, max = MAX_LEVEL, nullable = false } = {}) {
  if (value === '' || value === null || value === undefined) {
    if (nullable) return null;
    throw new Error(msg('Enter a number.', 'Заповніть числове поле.'));
  }
  if (typeof value !== 'number' && typeof value !== 'string') throw new Error(msg('Invalid number.', 'Некоректне число.'));
  if (typeof value === 'string' && !value.trim()) throw new Error(msg('Invalid number.', 'Некоректне число.'));
  const n = typeof value === 'string' ? Number(value.trim().replace(',', '.')) : value;
  if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n)))
    throw new Error(msg(`Enter ${integer ? 'an integer' : 'a number'} from ${min} to ${max}.`, `Потрібне ${integer ? 'ціле ' : ''}число від ${min} до ${max}.`));
  return n;
}
export function validatePreset(preset, catalog = null) {
  const text = (s, max = 200) => typeof s === 'string' && s.length <= max;
  const id = s => typeof s === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(s) && !['constructor', 'prototype'].includes(s);
  if (!preset || !id(preset.id) || !text(preset.name, 100) || !preset.name.trim() ||
      !['community', 'archived', 'custom'].includes(preset.status) ||
      !text(preset.version, 40) || !text(preset.description, 2000) ||
      !text(preset.updated, 40) || !Array.isArray(preset.sourceIds) ||
      !preset.sourceIds.every(s => id(s)) || !Array.isArray(preset.changelog) ||
      preset.changelog.length > 100 || !preset.changelog.every(s => text(s, 2000)) ||
      !preset.variants || typeof preset.variants !== 'object' || Array.isArray(preset.variants))
    throw new Error(msg('Invalid preset format.', 'Некоректний формат пресету.'));
  const variants = Object.entries(preset.variants);
  if (!variants.length || variants.length > 101) throw new Error(msg('At least one target set is required.', 'Потрібен хоча б один набір цілей.'));
  for (const [key, entries] of variants) {
    if (!(key === 'general' || /^(0|[1-9]\d?)$/.test(key)) || !Array.isArray(entries) || entries.length > 100) throw new Error(msg('Invalid DH variant.', 'Некоректний набір DH.'));
    const ids = new Set();
    for (const e of entries) {
      if (!e || !id(e.unitId) || ids.has(e.unitId) || !text(e.name, 100) || !e.name.trim() ||
          !MODES.includes(e.mode) || !id(e.roleId) || !(e.promotionId === null || id(e.promotionId)) ||
          !text(e.notes, 2000)) throw new Error(msg('Check unit names, IDs, and target modes.', 'Перевірте назви, ID та типи цілей юнітів.'));
      ids.add(e.unitId);
      if (typeof e.priority !== 'number') throw new Error(msg('Priority must be a number.', 'Priority має бути числом.'));
      numberValue(e.priority, { min: 1, max: 100 });
      if (['ratio', 'fixed'].includes(e.mode) && typeof e.value !== 'number') throw new Error(msg('Target must be a number.', 'Target має бути числом.'));
      if (e.mode === 'ratio') numberValue(e.value, { integer: false, min: 0.000001, max: 100 });
      else if (e.mode === 'fixed') numberValue(e.value, { min: 1 });
      else if (e.value !== null) throw new Error(msg('Value must be null for non-numeric targets.', 'Для цілі без числа value має бути null.'));
      if (catalog) validateEntryReference(e, catalog);
    }
    if (catalog) validateDeck(entries, catalog);
  }
  return preset;
}
export const CORE_UNIT_IDS = ['town-archers', 'castle'];
const DEFAULT_CORE_ENTRIES = {
  'town-archers': { unitId: 'town-archers', name: 'Town Archers', roleId: 'core-dps', promotionId: null, mode: 'none', value: null, priority: 1, notes: '' },
  castle: { unitId: 'castle', name: 'Castle', roleId: 'defense', promotionId: null, mode: 'none', value: null, priority: 2, notes: '' }
};
export function ensureCoreEntries(entries = [], catalog = null) {
  const list = [...entries];
  const fallbackRole = catalog?.roles?.find(r => r.enabled)?.id ?? 'optional';
  const fallbackMode = catalog?.targetModes?.find(m => m.enabled && ['none', 'optional'].includes(m.id))?.id ?? 'none';
  for (const unitId of CORE_UNIT_IDS) {
    if (!list.some(e => e.unitId === unitId)) {
      const u = catalog ? unitById(catalog, unitId) : null;
      const base = DEFAULT_CORE_ENTRIES[unitId];
      list.push({
        ...base,
        name: u?.name ?? base.name,
        roleId: catalog && !catalog.roles.some(r => r.id === base.roleId) ? fallbackRole : base.roleId,
        mode: catalog && !catalog.targetModes.some(m => m.id === base.mode) ? fallbackMode : base.mode,
        priority: list.length + 1
      });
    }
  }
  return list;
}
// Numeric variants are retained only for compatibility with older presets.
export function entriesFor(preset, dh = null) {
  if (dh === null) return { entries: preset.variants.general ?? Object.values(preset.variants)[0] ?? [], specific: false };
  const specific = Object.hasOwn(preset.variants, String(dh));
  return { entries: (specific ? preset.variants[String(dh)] : null) ?? (Object.hasOwn(preset.variants, 'general') ? preset.variants.general : null) ?? [], specific };
}
/** Target level of a ratio goal: the product rounded up, tolerant of floating-point noise. */
export function ratioTarget(wave, ratio) {
  const raw = wave * ratio;
  return Math.ceil(raw - Number.EPSILON * Math.max(1, raw) * 4);
}
/** Shortest ratio whose target at `wave` is exactly `level`; null when the level cannot be expressed as a valid ratio. */
export function ratioForLevel(level, wave) {
  if (!Number.isInteger(level) || !Number.isInteger(wave) || level < 1 || wave < 1) return null;
  for (let digits = 2; digits <= 12; digits++) {
    const scale = 10 ** digits;
    for (const round of [Math.round, Math.floor]) {
      const ratio = round(level / wave * scale) / scale;
      if (ratio >= 0.000001 && ratio <= 100 && ratioTarget(wave, ratio) === level) return ratio;
    }
  }
  return null;
}
export function evaluate(entry, profile) {
  let target = null;
  if (entry.mode === 'ratio' && profile.wave > 0) target = ratioTarget(profile.wave, entry.value);
  if (entry.mode === 'fixed') target = entry.value;
  const current = Object.hasOwn(profile.levels, entry.unitId) ? profile.levels[entry.unitId] : null;
  const progress = current !== null && target > 0 ? current / target : null;
  let status = 'unknown';
  if (entry.mode === 'none' || entry.mode === 'optional') status = 'untargeted';
  else if (progress !== null) status = progress < 0.8 ? 'behind' : progress < 1 ? 'close' : progress > 1.1 ? 'over' : 'ready';
  return { ...entry, current, target, progress, status, deficit: progress === null ? null : Math.max(0, target - current),
    difference: progress === null ? null : current - target, actualRatio: current !== null && profile.wave > 0 ? current / profile.wave : null };
}
export function analyze(preset, profile, dh = null, catalog = null) {
  const { entries, specific } = entriesFor(preset, dh);
  const rows = entries.map(e => {
    const u = catalog ? unitById(catalog, e.unitId) : null;
    const effectiveEntry = u && !supportsLevel(u) ? { ...e, mode: 'none', value: null } : e;
    const row = evaluate(effectiveEntry, profile);
    if (!catalog) return row;
    const selected = profile.promotions[e.unitId] ?? null;
    const promotionMismatch = effectiveEntry.promotionId !== null && selected !== effectiveEntry.promotionId;
    return { ...row, name: u?.name ?? e.name, role: catalog.roles.find(r => r.id === e.roleId)?.name ?? e.roleId,
      promotion: promotionById(u,effectiveEntry.promotionId)?.name ?? '', actualPromotion: promotionById(u,selected)?.name ?? '',
      promotionMismatch, maxLevel: u?.maxLevel ?? null, currency: catalog.currencies.find(c => c.id === u?.currencyId)?.name ?? null,
      targetAboveCap: row.target !== null && u?.maxLevel !== null && row.target > u?.maxLevel };
  });
  const targeted = rows.filter(e => e.mode === 'ratio' || e.mode === 'fixed');
  const known = targeted.filter(e => e.progress !== null);
  const complete = targeted.length > 0 && known.length === targeted.length && !rows.some(e => e.promotionMismatch || e.targetAboveCap);
  // Missing inputs never silently become zero or disappear from the coverage.
  const readiness = complete ? known.reduce((sum, e) => sum + Math.min(1, e.progress), 0) / known.length * 100 : null;
  return { rows, readiness, complete, known: known.length, total: targeted.length, specific };
}
/** Units recorded in the account: a level entry (even an unknown one) or a chosen promotion. Castle and Town Archers are implicit. */
export function ownedUnitIds(profile, catalog) {
  const ids = new Set([...Object.keys(profile.levels ?? {}), ...Object.keys(profile.promotions ?? {})]);
  return catalog.units.filter(u => ids.has(u.id) && !CORE_UNIT_IDS.includes(u.id)).map(u => u.id);
}
export function sortUpgrades(rows, mode = 'relative') {
  return rows.filter(e => e.deficit > 0 && !e.promotionMismatch && !e.targetAboveCap).sort((a, b) =>
    (mode === 'gold' ? (a.goldCost ?? Infinity) - (b.goldCost ?? Infinity) : mode === 'absolute' ? b.deficit - a.deficit : mode === 'priority' ? a.priority - b.priority : a.progress - b.progress) ||
    a.priority - b.priority || a.name.localeCompare(b.name));
}
export function newProfile() {
  return { name: ui().defaultProfileName, wave: null, levels: {}, promotions: {}, equipment: {} };
}
export function initialState(catalog = null) {
  return { schemaVersion: SCHEMA_VERSION, catalog, profile: newProfile(), activePreset: null, customPresets: [], snapshots: [], updatedAt: null };
}
export function demoProfile() {
  return { name: ui().demoProfileName, wave: 120000, gold: 2_000_000_000, promotions: {archer:'dark-lightning-archer',assassin:'dark-assassin','white-mage':'pure-wizard'},
    levels: { 'town-archers': 11200, thor: 5100, zeus: 3550, archer: 3780, castle: 6900, 'dark-skeleton': 31, assassin: 51, 'white-mage': 21 } };
}
export function validateProfile(profile, catalog = null) {
  if (!profile || typeof profile.name !== 'string' || profile.name.length > 100) throw new Error(msg('Invalid profile.', 'Некоректний профіль.'));
  if (profile.wave !== null && typeof profile.wave !== 'number') throw new Error(msg('Wave must be a number.', 'Wave має бути числом.'));
  numberValue(profile.wave, { nullable: true, min: 1 });
  if (!profile.levels || Array.isArray(profile.levels) || typeof profile.levels !== 'object' ||
      Object.keys(profile.levels).length > 500 || !profile.promotions || Object.keys(profile.promotions).length > 500 || typeof profile.promotions !== 'object' || Array.isArray(profile.promotions))
    throw new Error(msg('Invalid levels or promotions.', 'Некоректні рівні або promotions.'));
  for (const [id, level] of Object.entries(profile.levels)) {
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id) || ['constructor', 'prototype'].includes(id)) throw new Error(msg('Invalid unit ID.', 'Некоректний ID юніта.'));
    if (level !== null && typeof level !== 'number') throw new Error(msg('Level must be a number or null.', 'Рівень має бути числом або null.'));
    if(catalog && !unitById(catalog,id)) throw new Error(msg(`Unit ${id} is missing from the catalog.`, `Юніт ${id} відсутній у каталозі.`));
    const u = catalog && unitById(catalog, id);
    numberValue(level, { nullable: true, min: minLevel(u), max: levelLimit(u) });
  }
  for (const [id, promotion] of Object.entries(profile.promotions)) {
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id) || ['constructor', 'prototype'].includes(id) || typeof promotion !== 'string' || promotion.length > 100) throw new Error(msg('Invalid promotion.', 'Некоректний promotion.'));
    if(catalog && (!supportsPromotion(unitById(catalog,id)) || !promotionById(unitById(catalog,id),promotion))) throw new Error(msg(`Promotion ${promotion} does not belong to unit ${id}.`, `Promotion ${promotion} не належить юніту ${id}.`));
  }
  // Optional planning inputs; absent in saves made before v0.3.
  for (const key of ['gold', 'goldPerWave']) if (profile[key] !== undefined && profile[key] !== null) {
    if (typeof profile[key] !== 'number') throw new Error(msg('Gold must be a number.', 'Золото має бути числом.'));
    numberValue(profile[key], { min: 0, max: 1e18 });
  }
  validateEquipment(profile.equipment, catalog);
  validateOrbState(profile, catalog);
  return profile;
}
const DAY_MS = 86400000;
const sameLocalDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const sameProgress = (a, b) => a.wave === b.wave && JSON.stringify([a.levels, a.promotions]) === JSON.stringify([b.levels, b.promotions]);
const latestSnapshot = snapshots => snapshots.reduce((latest, s) => !latest || Date.parse(s.createdAt) > Date.parse(latest.createdAt) ? s : latest, null);
/** Automatic snapshots older than `keepDays` are reduced to the last one of each week; manual snapshots are never touched. */
export function thinSnapshots(snapshots, now = new Date(), keepDays = 60) {
  const cutoff = now.getTime() - keepDays * DAY_MS, weekly = new Map();
  for (const s of snapshots) {
    const time = Date.parse(s.createdAt);
    if (!s.auto || time >= cutoff) continue;
    const week = Math.floor(time / (7 * DAY_MS));
    if (!weekly.has(week) || Date.parse(weekly.get(week).createdAt) < time) weekly.set(week, s);
  }
  const kept = new Set(weekly.values());
  return snapshots.filter(s => !s.auto || Date.parse(s.createdAt) >= cutoff || kept.has(s));
}
/**
 * History without manual work: one automatic snapshot per calendar day, rewritten while
 * the player keeps editing that day so it ends up holding the day's final state.
 * It stores no catalog copy (the largest part of a manual snapshot), so years of daily
 * history stay small. Returns 'created', 'updated' or null when nothing was recorded.
 */
export function recordAutoSnapshot(state, { preset, label, id, now = new Date() }) {
  const profile = state.profile;
  if (profile.wave === null || profile.wave === undefined) return null;
  // One automatic snapshot per day, even when a manual one was saved after it.
  const todays = latestSnapshot(state.snapshots.filter(s => s.auto && sameLocalDay(new Date(s.createdAt), now)));
  if (todays) {
    Object.assign(todays, { label, createdAt: now.toISOString(), profile: clone(profile), preset: clone(preset) });
    return 'updated';
  }
  const latest = latestSnapshot(state.snapshots);
  if (latest && sameProgress(latest.profile, profile)) return null;
  state.snapshots = thinSnapshots(state.snapshots, now);
  if (state.snapshots.length >= 1000) return null;
  state.snapshots.push({ id, label, createdAt: now.toISOString(), auto: true, profile: clone(profile), preset: clone(preset) });
  return 'created';
}
/** What changed since the last snapshot that is not today's rolling one: wave and every level that moved. */
export function progressSince(snapshots, profile, now = new Date()) {
  const base = [...snapshots].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .find(s => !(s.auto && sameLocalDay(new Date(s.createdAt), now)));
  if (!base) return null;
  const units = Object.keys(profile.levels).map(id => ({ id, from: base.profile.levels[id] ?? null, to: profile.levels[id] ?? null }))
    .filter(u => u.from !== null && u.to !== null && u.to !== u.from).map(u => ({ ...u, delta: u.to - u.from }));
  const wave = base.profile.wave !== null && profile.wave !== null && profile.wave !== base.profile.wave ? profile.wave - base.profile.wave : null;
  return { since: base.createdAt, label: base.label, wave, units };
}
// Remove the retired account-wide setting; Devil Horn remains in profile.levels.
export function migrateGlobalDh(state) {
  let changed = false;
  const remove = (object, key) => {
    if (object && Object.hasOwn(object, key)) { delete object[key]; changed = true; }
  };
  remove(state?.profile, 'dh');
  remove(state?.catalog, 'dhModes');
  for (const snapshot of Array.isArray(state?.snapshots) ? state.snapshots : []) {
    remove(snapshot?.profile, 'dh');
    remove(snapshot?.catalog, 'dhModes');
  }
  return changed;
}
export function validateState(state, builtins = []) {
  if (!state || state.schemaVersion !== SCHEMA_VERSION) throw new Error(msg('Unknown file version. GC Planner v2 or v1 migration is required.', 'Невідома версія файлу. Потрібен GC Planner v2 або міграція v1.'));
  if (state.saveRevision !== undefined && (typeof state.saveRevision !== 'string' || !/^[a-zA-Z0-9-]{1,100}$/.test(state.saveRevision)))
    throw new Error(msg('Invalid save revision.', 'Некоректна версія збереження.'));
  if (state.updatedAt !== null && (typeof state.updatedAt !== 'string' || !Number.isFinite(Date.parse(state.updatedAt))))
    throw new Error(msg('Invalid save timestamp.', 'Некоректна дата збереження.'));
  const catalog = validateCatalog(state.catalog);
  builtins.forEach(p => validatePreset(p,catalog));
  if(state.migrationNotes !== undefined && (!Array.isArray(state.migrationNotes) || state.migrationNotes.length > 5000 || !state.migrationNotes.every(n=>typeof n==='string' && n.length<=2000)))
    throw new Error(msg('Invalid migration report.', 'Некоректний звіт міграції.'));
  validateProfile(state.profile, catalog);
  if (!Array.isArray(state.customPresets) || state.customPresets.length > 100 ||
      !Array.isArray(state.snapshots) || state.snapshots.length > 1000) throw new Error(msg('Preset or snapshot limit exceeded.', 'Перевищено ліміт пресетів або snapshots.'));
  const ids = new Set(builtins.map(p => p.id));
  for (const p of state.customPresets) {
    validatePreset(p, catalog);
    if (p.status !== 'custom' || ids.has(p.id)) throw new Error(msg('Custom preset ID conflict.', 'Конфлікт ID власного пресету.'));
    ids.add(p.id);
  }
  if (state.activePreset !== null && state.activePreset !== '' && !ids.has(state.activePreset)) throw new Error(msg('Selected preset is missing.', 'Обраний пресет відсутній.'));
  const snapshotIds = new Set();
  for (const s of state.snapshots) {
    if (!s || typeof s.id !== 'string' || s.id.length > 100 || snapshotIds.has(s.id) ||
        typeof s.createdAt !== 'string' || !Number.isFinite(Date.parse(s.createdAt)) ||
        typeof s.label !== 'string' || s.label.length > 100) throw new Error(msg('Invalid snapshot.', 'Некоректний snapshot.'));
    snapshotIds.add(s.id);
    if(s.catalog)validateCatalog(s.catalog);
    validateProfile(s.profile, s.catalog ?? catalog);
    validatePreset(s.preset, s.catalog ?? catalog);
  }
  migrateGlobalDh(state);
  return state;
}
export function compareSnapshots(a, b) {
  const days = (Date.parse(b.createdAt) - Date.parse(a.createdAt)) / 86400000;
  const waveDelta = a.profile.wave !== null && b.profile.wave !== null ? b.profile.wave - a.profile.wave : null;
  const ids = [...new Set([...Object.keys(a.profile.levels), ...Object.keys(b.profile.levels)])];
  return { days, waveDelta, wavesPerDay: days > 0 && waveDelta !== null ? waveDelta / days : null,
    units: ids.map(id => {
      const from = a.profile.levels[id] ?? null, to = b.profile.levels[id] ?? null;
      return { id, from, to, delta: from !== null && to !== null ? to - from : null,
        ratioFrom: from !== null && a.profile.wave > 0 ? from / a.profile.wave : null,
        ratioTo: to !== null && b.profile.wave > 0 ? to / b.profile.wave : null };
    }) };
}
