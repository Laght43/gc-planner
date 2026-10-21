import { getLang } from './i18n.js';

// IDs are stable references. Labels may be changed without rewriting player data.
export const isId = s => typeof s === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(s) && !['constructor', 'prototype'].includes(s);
const text = (s, max = 100) => typeof s === 'string' && s.length <= max && s.trim().length > 0;
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const msg = (en, uk) => getLang() === 'uk' ? uk : en;
export const unitById = (catalog, id) => catalog.units.find(u => u.id === id);
export const promotionById = (unit, id) => unit?.promotions.find(p => p.id === id);
export const supportsPromotion = unit => unit?.kind === 'hero' && unit.promotions.length > 0;
export const supportsRole = unit => ['hero', 'leader'].includes(unit?.kind);
export const supportsLevel = unit => !!unit && unit.kind !== 'building' && !(unit.kind === 'treasure' && unit.maxLevel === 1);
export function validateCatalog(c) {
  assert(c && c.schemaVersion === 1, msg('Unknown catalog version.', 'Невідома версія каталогу.'));
  for (const key of ['categories','roles','currencies','targetModes','dhModes','units']) {
    assert(Array.isArray(c[key]) && c[key].length <= 500, msg(`Invalid list ${key} (up to 500 entries).`, `Некоректний список ${key} (до 500 записів).`));
    const seen = new Set();
    for (const item of c[key]) {
      assert(item && isId(item.id) && !seen.has(item.id) && text(item.name), msg(`Check IDs and names in ${key}.`, `Перевірте ID та назви у ${key}.`));
      seen.add(item.id);
      if (key !== 'categories') assert(typeof item.enabled === 'boolean', msg(`Enabled flag required: ${item.name}.`, `Потрібний прапорець активності: ${item.name}.`));
    }
  }
  assert(c.categories.length && c.roles.length && c.targetModes.length && c.dhModes.length, msg('Categories, roles, target modes, and DH lists cannot be empty.', 'Списки категорій, ролей, цілей і DH не можуть бути порожніми.'));
  for (const category of c.categories) assert(category.slotLimit === null || Number.isInteger(category.slotLimit) && category.slotLimit >= 1 && category.slotLimit <= 100, msg(`Slot limit for ${category.name}: integer 1–100 or blank.`, `Ліміт слотів ${category.name}: ціле 1–100 або порожньо.`));
  for (const key of ['roles','targetModes','dhModes']) assert(c[key].some(o=>o.enabled), msg(`At least one enabled option is required in ${key}.`, `У списку ${key} потрібне хоча б одне доступне значення.`));
  assert(c.targetModes.some(o=>o.enabled && ['none','optional'].includes(o.id)), msg('Keep "No target" or "Optional" enabled for adding new units.', 'Залиште доступним «Без цілі» або «Опціонально» для додавання нових юнітів.'));
  for (const mode of c.targetModes) assert(['ratio','fixed','none','optional'].includes(mode.id), msg('Four target modes are supported; you can edit their labels and availability.', 'Доступні чотири алгоритми цілей; можна змінити їхні назви й доступність.'));
  for (const dh of c.dhModes) assert(/^(0|[1-9]\d?)$/.test(dh.id), msg('DH ID must be an integer from 0 to 99.', 'ID DH має бути цілим від 0 до 99.'));
  assert(c.dhModes.some(d => d.id === '0'), msg('Keep "No DH" mode with ID 0.', 'Залиште режим «Без DH» з ID 0.'));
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
    assert(unit.kind === 'hero' || unit.promotions.length === 0, msg(`${unit.name}: promotions are only allowed in the "Heroes" category.`, `${unit.name}: promotions дозволені лише категорії «Герої».`));
    const ids = new Set();
    for (const p of unit.promotions) {
      assert(p && isId(p.id) && !ids.has(p.id) && text(p.name) && typeof p.enabled === 'boolean', msg(`Invalid or duplicate promotion: ${unit.name}.`, `Некоректний або повторний promotion: ${unit.name}.`));
      ids.add(p.id);
    }
  }
  return c;
}
export function validateEntryReference(entry, catalog) {
  const u = unitById(catalog, entry.unitId);
  assert(u, msg(`Unit ${entry.name || entry.unitId} is missing from the catalog.`, `Юніт ${entry.name || entry.unitId} відсутній у каталозі.`));
  assert(catalog.roles.some(r => r.id === entry.roleId), msg(`${u.name}: role is missing from the catalog.`, `${u.name}: роль відсутня в каталозі.`));
  assert(catalog.targetModes.some(m => m.id === entry.mode), msg(`${u.name}: target mode is missing from the catalog.`, `${u.name}: тип цілі відсутній у каталозі.`));
  assert(entry.promotionId === null || u.kind === 'hero' && !!promotionById(u, entry.promotionId), msg(`${u.name}: promotion does not belong to this base hero.`, `${u.name}: promotion не належить цьому базовому герою.`));
  if (entry.mode === 'fixed') {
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

// v1 stored final promotions as independent units. Keep player values, merge identity.
export const LEGACY_ALIASES = {
  'dark-lightning-archer':['archer','dark-lightning-archer'], 'dark-bowmaster':['archer','dark-bow-master'],
  'dark-hunter':['hunter','dark-hunter'], sniper:['hunter','sniper'], 'dark-elf':['elf','dark-elf'],
  'stone-giant':['giant','stone-giant'], 'pure-wizard':['white-mage','pure-wizard'], 'dark-assassin':['assassin','dark-assassin'],
  'death-worm':['worm',null], 'ice-sorcerer':['ice-sorceress',null]
};
export function migrateV1(input, defaultCatalog) {
  const state = structuredClone(input), catalog = structuredClone(defaultCatalog), notes = [];
  assert(state.schemaVersion === 1, msg('Expected v1 backup.', 'Очікується резервна копія v1.'));
  const remember = note => { if (!notes.includes(note)) notes.push(note); };
  function ensureUnit(id, name = id, promotion = '') {
    const [baseId, aliasPromotion] = LEGACY_ALIASES[id] ?? [id,null];
    let u = unitById(catalog, baseId);
    if (!u) {
      u = {id:baseId,name,kind:promotion ? 'hero' : 'unclassified',enabled:true,maxLevel:null,currencyId:null,promotions:[],icon:'target',color:'teal',notes:msg('Migrated from legacy save; check category.', 'Перенесено зі старого збереження; перевірте категорію.')};
      catalog.units.push(u); remember(msg(`Added from save: ${name}. Check category in the admin panel.`, `Додано зі збереження: ${name}. Перевірте категорію в адмінпанелі.`));
    }
    let promotionId = aliasPromotion;
    if (!promotionId && promotion && u.kind === 'hero') {
      let p = u.promotions.find(p => p.id === promotion || p.name.toLowerCase() === promotion.toLowerCase());
      if (!p) { p={id:`legacy-${u.promotions.length+1}`,name:promotion,enabled:true};u.promotions.push(p);remember(msg(`${u.name}: preserved custom promotion "${promotion}". Verify name.`, `${u.name}: збережено власний promotion «${promotion}». Перевірте назву.`)); }
      promotionId=p.id;
    } else if (promotion && u.kind !== 'hero') remember(msg(`${u.name}: legacy promotion field "${promotion}" removed. Original kept in v1 backup.`, `${u.name}: старе поле promotion «${promotion}» прибрано. Оригінал міститься у копії v1.`));
    return [u,promotionId];
  }
  function preset(p) {
    for (const [key, rows] of Object.entries(p.variants)) {
      const result=[];
      for (const row of rows) {
        const [u,promotionId]=ensureUnit(row.unitId,row.name,row.promotion ?? '');
        let role=catalog.roles.find(r => r.name === row.role);
        if(!role){role={id:`legacy-role-${catalog.roles.length+1}`,name:row.role,enabled:true};catalog.roles.push(role);}
        const entry={...row,unitId:u.id,name:u.name,promotionId,roleId:role.id};delete entry.promotion;delete entry.role;
        if(result.some(e=>e.unitId===u.id)){remember(msg(`${p.name}: alternative branches of ${u.name} merged; kept first target. Check preset. Full legacy entries are in v1 backup.`, `${p.name}: альтернативні гілки ${u.name} об’єднано; залишено перший target. Перевірте пресет. Повні старі записи — у копії v1.`));continue;}
        result.push(entry);
      }
      p.variants[key]=result.map((e,i)=>({...e,priority:i+1}));
    }
    return p;
  }
  function profile(p) {
    const levels={}, promotions={};
    for (const [id,value] of Object.entries(p.levels)) {
      const [u,promotionId]=ensureUnit(id,id,p.promotions[id] ?? '');
      if(Object.hasOwn(levels,u.id) && levels[u.id] !== value){remember(msg(`${u.name}: distinct legacy levels merged; kept higher level. Originals in v1 backup.`, `${u.name}: різні старі рівні об’єднано; використано більший. Оригінали — у копії v1.`));levels[u.id]=Math.max(levels[u.id] ?? 0,value ?? 0);}
      else levels[u.id]=value;
      if(promotionId && !Object.hasOwn(promotions,u.id))promotions[u.id]=promotionId;
    }
    for (const [id,value] of Object.entries(p.promotions)) {
      const [u,promotionId]=ensureUnit(id,id,value);
      if(promotionId && !Object.hasOwn(promotions,u.id))promotions[u.id]=promotionId;
    }
    return {...p,levels,promotions};
  }
  state.customPresets=state.customPresets.map(preset);
  state.profile=profile(state.profile);
  for (const snapshot of state.snapshots) {
    snapshot.legacyOriginal={profile:structuredClone(snapshot.profile),preset:structuredClone(snapshot.preset)};
    snapshot.preset=preset(snapshot.preset); snapshot.profile=profile(snapshot.profile);
  }
  state.catalog=catalog;state.schemaVersion=2;state.migrationNotes=notes;
  for(const s of state.snapshots)s.catalog=structuredClone(catalog);
  return state;
}
