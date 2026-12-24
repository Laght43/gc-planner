// Builds travel between players as a small JSON document or as a link. The
// receiver's own catalog decides what is valid; nothing here trusts the input.
import { getLang } from './i18n.js';
import { unitById, supportsLevel, supportsPromotion, promotionById } from './catalog.js';
import { CORE_UNIT_IDS, ensureCoreEntries, ownedUnitIds, ratioForLevel, validatePreset } from './core.js';

export const BUILD_FORMAT = 'gc-planner-build';
export const BUILD_LINK_PREFIX = 'build=';
const MAX_LINK_LENGTH = 20000;
const msg = (en, uk) => getLang() === 'uk' ? uk : en;
const MODE_CODES = { ratio: 'r', fixed: 'f', none: 'n', optional: 'o' };
const MODES_BY_CODE = Object.fromEntries(Object.entries(MODE_CODES).map(([mode, code]) => [code, mode]));
const generalEntries = preset => preset.variants.general ?? Object.values(preset.variants)[0] ?? [];

/** Portable form of a preset: targets only, no account data. */
export function exportBuild(preset) {
  return { format: BUILD_FORMAT, version: 1, name: preset.name, description: preset.description,
    entries: generalEntries(preset).map(e => ({ unitId: e.unitId, roleId: e.roleId, promotionId: e.promotionId, mode: e.mode, value: e.value, notes: e.notes })) };
}
const toBase64Url = text => {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
};
const fromBase64Url = text => {
  const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, c => c.charCodeAt(0)));
};
/** Link payload: rows are positional to keep the URL short; notes stay in the file export. */
export function encodeBuildLink(preset) {
  const build = exportBuild(preset);
  return BUILD_LINK_PREFIX + toBase64Url(JSON.stringify({ v: 1, n: build.name, d: build.description,
    e: build.entries.map(e => [e.unitId, MODE_CODES[e.mode], e.value, e.roleId, e.promotionId]) }));
}
export function decodeBuildLink(hash) {
  const invalid = () => new Error(msg('This build link is damaged or incomplete.', 'Посилання на білд пошкоджене або неповне.'));
  const text = String(hash ?? '').replace(/^#/, '');
  if (!text.startsWith(BUILD_LINK_PREFIX) || text.length > MAX_LINK_LENGTH) throw invalid();
  let data;
  try { data = JSON.parse(fromBase64Url(text.slice(BUILD_LINK_PREFIX.length))); } catch { throw invalid(); }
  if (!data || data.v !== 1 || !Array.isArray(data.e)) throw invalid();
  return { format: BUILD_FORMAT, version: 1, name: data.n, description: data.d ?? '',
    entries: data.e.map(row => Array.isArray(row) ? { unitId: row[0], mode: MODES_BY_CODE[row[1]], value: row[2] ?? null, roleId: row[3], promotionId: row[4] ?? null, notes: '' } : null) };
}
/** Turns a shared build into a custom preset for this catalog. Unknown units stop the import with their names. */
export function importBuild(data, catalog, { id, today }) {
  const invalid = () => new Error(msg('This is not a GC Planner build file.', 'Це не файл білда GC Planner.'));
  if (!data || data.format !== BUILD_FORMAT || data.version !== 1 || !Array.isArray(data.entries) || data.entries.length > 100 ||
      typeof data.name !== 'string' || !data.name.trim()) throw invalid();
  const unknown = [], entries = [];
  const defaultRole = catalog.roles.find(r => r.enabled)?.id ?? catalog.roles[0].id;
  const noTarget = catalog.targetModes.find(m => ['none', 'optional'].includes(m.id))?.id ?? 'none';
  for (const raw of data.entries) {
    if (!raw || typeof raw.unitId !== 'string') throw invalid();
    const unit = unitById(catalog, raw.unitId);
    if (!unit) { unknown.push(raw.unitId.slice(0, 80)); continue; }
    if (entries.some(e => e.unitId === unit.id)) continue;
    const mode = Object.hasOwn(MODE_CODES, raw.mode) && supportsLevel(unit) ? raw.mode : noTarget;
    entries.push({ unitId: unit.id, name: unit.name,
      roleId: catalog.roles.some(r => r.id === raw.roleId) ? raw.roleId : defaultRole,
      promotionId: supportsPromotion(unit) && promotionById(unit, raw.promotionId) ? raw.promotionId : null,
      mode, value: ['ratio', 'fixed'].includes(mode) ? raw.value : null, priority: entries.length + 1,
      notes: typeof raw.notes === 'string' ? raw.notes.slice(0, 2000) : '' });
  }
  if (unknown.length) throw new Error(msg(`This build has units the planner does not know: ${unknown.join(', ')}.`, `У білді є юніти, яких немає в планері: ${unknown.join(', ')}.`));
  const preset = { id, name: data.name.trim().slice(0, 100), version: '1.0.0', description: typeof data.description === 'string' ? data.description.slice(0, 2000) : '',
    status: 'custom', updated: today, sourceIds: [], changelog: [msg(`${today}: added from another player.`, `${today}: додано від іншого гравця.`)],
    variants: { general: ensureCoreEntries(entries, catalog).map((e, i) => ({ ...e, priority: i + 1 })) } };
  return validatePreset(preset, catalog);
}

/**
 * The level a unit with a small fixed cap aims at: the cap itself. Devil Horn stays where it is
 * (a higher one makes the game harder, so it is the player's choice); null means no target.
 */
export function fixedGoal(unit, profile) {
  if (unit.id !== 'devil-horn') return unit.maxLevel;
  const level = profile.levels[unit.id] ?? null;
  return level > 0 ? Math.min(level, unit.maxLevel ?? level) : null;
}
const GOLD_SCALING_KINDS = ['hero', 'leader', 'tower', 'castle', 'army'];
/**
 * A starting build derived from the account itself, so no number is invented:
 * gold units keep their current level-to-wave ratio, small fixed caps follow `fixedGoal`,
 * everything else is listed without a target. Slot limits keep the highest levels.
 */
export function buildFromAccount(profile, catalog, { id, name, today }) {
  const hasMode = mode => catalog.targetModes.some(m => m.id === mode && m.enabled);
  const noTarget = catalog.targetModes.find(m => m.enabled && ['none', 'optional'].includes(m.id))?.id ?? 'none';
  const role = (...ids) => ids.find(roleId => catalog.roles.some(r => r.id === roleId && r.enabled)) ?? catalog.roles.find(r => r.enabled)?.id ?? catalog.roles[0].id;
  const target = unit => {
    const level = profile.levels[unit.id] ?? null;
    if (!supportsLevel(unit)) return [noTarget, null];
    const capped = unit.maxLevel !== null && unit.maxLevel !== undefined;
    if (capped && unit.maxLevel <= 120) {
      const goal = fixedGoal(unit, profile);
      return goal !== null && hasMode('fixed') ? ['fixed', goal] : [noTarget, null];
    }
    if (!capped && unit.currencyId === 'gold' && GOLD_SCALING_KINDS.includes(unit.kind) && hasMode('ratio')) {
      const ratio = ratioForLevel(level, profile.wave);
      if (ratio !== null) return ['ratio', ratio];
    }
    return [noTarget, null];
  };
  const entry = (unit, roleId) => { const [mode, value] = target(unit); return { unitId: unit.id, name: unit.name, roleId, promotionId: profile.promotions[unit.id] ?? null, mode, value, priority: 1, notes: '' }; };
  const entries = [], skipped = [];
  for (const [unitId, roleId] of [['town-archers', role('core-dps')], ['castle', role('defense')]]) {
    const unit = unitById(catalog, unitId);
    if (unit) entries.push(entry(unit, roleId));
  }
  const owned = ownedUnitIds(profile, catalog).map(unitId => unitById(catalog, unitId));
  for (const category of catalog.categories) {
    const list = owned.filter(u => u.kind === category.id && !CORE_UNIT_IDS.includes(u.id))
      .sort((a, b) => (profile.levels[b.id] ?? -1) - (profile.levels[a.id] ?? -1) || a.name.localeCompare(b.name));
    const kept = category.slotLimit === null ? list : list.slice(0, category.slotLimit);
    skipped.push(...list.slice(kept.length).map(u => u.name));
    entries.push(...kept.map(u => entry(u, u.kind === 'leader' ? role('leader', 'core-dps') : role('dps', 'core-dps'))));
  }
  const preset = { id, name, version: '1.0.0', description: msg('Targets based on your current levels. They grow together with your wave.', 'Цілі з ваших поточних рівнів. Вони ростуть разом із хвилею.'),
    status: 'custom', updated: today, sourceIds: [], changelog: [msg(`${today}: created from the account.`, `${today}: створено з акаунта.`)],
    variants: { general: entries.map((e, i) => ({ ...e, priority: i + 1 })) } };
  return { preset: validatePreset(preset, catalog), skipped };
}
