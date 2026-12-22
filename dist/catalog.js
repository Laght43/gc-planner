import { getLang } from './i18n.js';

// IDs are stable references. Labels may be changed without rewriting player data.
export const isId = s => typeof s === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(s) && !['constructor', 'prototype'].includes(s);
const text = (s, max = 100) => typeof s === 'string' && s.length <= max && s.trim().length > 0;
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const msg = (en, uk) => getLang() === 'uk' ? uk : en;
export const unitById = (catalog, id) => catalog.units.find(u => u.id === id);
export const promotionById = (unit, id) => unit?.promotions.find(p => p.id === id);
export const canHavePromotions = unit => ['hero', 'tower'].includes(unit?.kind);
export const supportsPromotion = unit => canHavePromotions(unit) && unit.promotions.length > 0;
export const supportsRole = unit => ['hero', 'leader'].includes(unit?.kind);
export const supportsLevel = unit => !!unit && unit.kind !== 'building' && !(unit.kind === 'treasure' && unit.maxLevel === 1);
export function validateCatalog(c) {
  assert(c && c.schemaVersion === 1, msg('Unknown catalog version.', 'Невідома версія каталогу.'));
  for (const key of ['categories','roles','currencies','targetModes','units']) {
    assert(Array.isArray(c[key]) && c[key].length <= 500, msg(`Invalid list ${key} (up to 500 entries).`, `Некоректний список ${key} (до 500 записів).`));
    const seen = new Set();
    for (const item of c[key]) {
      assert(item && isId(item.id) && !seen.has(item.id) && text(item.name), msg(`Check IDs and names in ${key}.`, `Перевірте ID та назви у ${key}.`));
      seen.add(item.id);
      if (key !== 'categories') assert(typeof item.enabled === 'boolean', msg(`Enabled flag required: ${item.name}.`, `Потрібний прапорець активності: ${item.name}.`));
    }
  }
  assert(c.categories.length && c.roles.length && c.targetModes.length, msg('Categories, roles, and target mode lists cannot be empty.', 'Списки категорій, ролей і цілей не можуть бути порожніми.'));
  for (const category of c.categories) assert(category.slotLimit === null || Number.isInteger(category.slotLimit) && category.slotLimit >= 1 && category.slotLimit <= 100, msg(`Slot limit for ${category.name}: integer 1–100 or blank.`, `Ліміт слотів ${category.name}: ціле 1–100 або порожньо.`));
  for (const key of ['roles','targetModes']) assert(c[key].some(o=>o.enabled), msg(`At least one enabled option is required in ${key}.`, `У списку ${key} потрібне хоча б одне доступне значення.`));
  assert(c.targetModes.some(o=>o.enabled && ['none','optional'].includes(o.id)), msg('Keep "No target" or "Optional" enabled for adding new units.', 'Залиште доступним «Без цілі» або «Опціонально» для додавання нових юнітів.'));
  for (const mode of c.targetModes) assert(['ratio','fixed','none','optional'].includes(mode.id), msg('Four target modes are supported; you can edit their labels and availability.', 'Доступні чотири алгоритми цілей; можна змінити їхні назви й доступність.'));
  const names = new Set();
  for (const unit of c.units) {
    const normalizedName=unit.name.trim().toLowerCase();
    assert(!names.has(normalizedName), msg(`Base unit "${unit.name}" already exists. Add alternative branches as promotions.`, `Базовий юніт «${unit.name}» уже є. Альтернативну гілку додайте як promotion.`));names.add(normalizedName);
    assert(c.categories.some(k => k.id === unit.kind), msg(`Unknown category: ${unit.name}.`, `Невідома категорія: ${unit.name}.`));
    assert(unit.maxLevel === null || Number.isSafeInteger(unit.maxLevel) && unit.maxLevel >= 1 && unit.maxLevel <= 1_000_000_000, msg(`Invalid max level cap: ${unit.name}.`, `Некоректна максимальна межа рівня: ${unit.name}.`));
    assert(unit.currencyId === null || c.currencies.some(x => x.id === unit.currencyId), msg(`Unknown currency: ${unit.name}.`, `Невідома валюта: ${unit.name}.`));
    assert(typeof unit.notes === 'string' && unit.notes.length <= 2000, msg(`Notes for ${unit.name}: up to 2000 characters.`, `Примітка ${unit.name}: до 2000 символів.`));
    assert(typeof unit.icon === 'string' && /^[a-z-]+$/.test(unit.icon) && ['amber','violet','blue','teal','slate'].includes(unit.color), msg(`Invalid appearance for ${unit.name}.`, `Некоректне оформлення ${unit.name}.`));
    assert(Array.isArray(unit.promotions) && unit.promotions.length <= 100, msg(`Invalid promotions list: ${unit.name}.`, `Некоректний список promotions: ${unit.name}.`));
    assert(canHavePromotions(unit) || unit.promotions.length === 0, msg(`${unit.name}: promotions are only allowed for heroes and exterior towers.`, `${unit.name}: promotions дозволені лише героям та зовнішнім вежам.`));
    const ids = new Set();
    for (const p of unit.promotions) {
      assert(p && isId(p.id) && !ids.has(p.id) && text(p.name) && typeof p.enabled === 'boolean', msg(`Invalid or duplicate promotion: ${unit.name}.`, `Некоректний або повторний promotion: ${unit.name}.`));
      ids.add(p.id);
    }
  }
  return c;
}
/** `limits: false` accepts targets above the cap: a lowered cap must not make a stored build unreadable. */
export function validateEntryReference(entry, catalog, { limits = true } = {}) {
  const u = unitById(catalog, entry.unitId);
  assert(u, msg(`Unit ${entry.name || entry.unitId} is missing from the catalog.`, `Юніт ${entry.name || entry.unitId} відсутній у каталозі.`));
  assert(catalog.roles.some(r => r.id === entry.roleId), msg(`${u.name}: role is missing from the catalog.`, `${u.name}: роль відсутня в каталозі.`));
  assert(catalog.targetModes.some(m => m.id === entry.mode), msg(`${u.name}: target mode is missing from the catalog.`, `${u.name}: тип цілі відсутній у каталозі.`));
  assert(entry.promotionId === null || supportsPromotion(u) && !!promotionById(u, entry.promotionId), msg(`${u.name}: promotion does not belong to this base unit.`, `${u.name}: promotion не належить цьому базовому юніту.`));
  if (limits && entry.mode === 'fixed') {
    const min = minLevel(u);
    if (min > 1) assert(entry.value >= min, msg(`${u.name}: minimum level is +${min}.`, `${u.name}: мінімальний рівень +${min}.`));
    if (u.maxLevel !== null) assert(entry.value <= u.maxLevel, msg(`${u.name}: target exceeds cap of ${u.maxLevel}.`, `${u.name}: ціль перевищує задану межу ${u.maxLevel}.`));
  }
}
export function slotUsage(entries, catalog) {
  return catalog.categories.map(category => ({ ...category, used: entries.filter(e => unitById(catalog,e.unitId)?.kind === category.id).length }));
}
export function validateDeck(entries, catalog) {
  for (const slot of slotUsage(entries, catalog)) if (slot.slotLimit !== null)
    assert(slot.used <= slot.slotLimit, msg(`${slot.name} (${slot.id}): ${slot.used} entries, limit is ${slot.slotLimit}. Adjust the deck or slot settings.`, `${slot.name} (${slot.id}): ${slot.used} записів, ліміт ${slot.slotLimit}. Змініть набір або налаштування слотів.`));
}
export function minLevel(unit) { return unit?.id === 'devil-horn' ? 1 : 0; }
export function levelLimit(unit) { return unit?.maxLevel ?? 1_000_000_000; }
