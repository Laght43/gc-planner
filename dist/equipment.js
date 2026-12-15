import { getLang } from './i18n.js';
import { validateItemRunes } from './runes.js';

export const EQUIPMENT_SOURCE = 'https://grow-castle.fandom.com/wiki/Hero_Items';
export const RARITIES = ['B', 'A', 'S', 'L', 'E', 'U'];
export const WEAPON_TYPES = ['sword', 'bow', 'staff', 'hammer'];
export const ACCESSORY_TYPES = ['ring', 'earring', 'necklace', 'bracelet'];
export const MAX_EQUIPMENT_LEVEL = 100;
export const LINE_LIMITS = { B: 1, A: 2, S: 2, L: 3, E: 4, U: 4 };
export const U_PROPERTY_SOURCE = 'user-provided:u-properties:2026-10-21';
// Technical bound for archived lines from the previous, unverified U model.
export const MAX_IMPORTED_LINES = 16;
const stat = (id, en, uk, unit = '%', tier = 'normal', extra = {}) => ({ id, en, uk, unit, tier, source: EQUIPMENT_SOURCE, ...extra });
export const EQUIPMENT_STATS = [
  stat('damage-flat', 'Damage', 'Шкода', 'flat'),
  stat('damage-percent', 'Damage', 'Шкода'),
  stat('cold-damage', 'Cold damage', 'Шкода холодом'),
  stat('poison-damage', 'Poison damage', 'Шкода отрутою'),
  stat('fire-damage', 'Fire damage', 'Шкода вогнем'),
  stat('lightning-damage', 'Lightning damage', 'Шкода блискавкою'),
  stat('physical-damage', 'Physical damage', 'Фізична шкода'),
  stat('attack-speed', 'Attack speed', 'Швидкість атаки'),
  stat('critical-chance', 'Critical chance', 'Шанс критичного удару'),
  stat('critical-damage', 'Critical damage', 'Критична шкода'),
  stat('mp-cost-decrease', 'MP cost reduction', 'Зменшення витрат мани'),
  stat('cooldown-percent', 'Cooldown reduction', 'Скорочення перезарядки'),
  stat('gold-per-hit', 'Gold per hit', 'Золото за удар', 'flat'),
  stat('knockback-chance', 'Knockback chance', 'Шанс відкидання'),
  stat('stun-chance', 'Stun chance', 'Шанс оглушення'),
  stat('cooldown-seconds', 'Cooldown reduction', 'Скорочення перезарядки', 'seconds', 'legendary'),
  stat('area-skill-damage', 'Area skill damage', 'Шкода умінь по площі', '%', 'legendary'),
  stat('slow-seconds', 'Slow duration', 'Тривалість сповільнення', 'seconds', 'legendary'),
  stat('air-damage', 'Air damage', 'Шкода повітряним цілям', '%', 'legendary'),
  stat('boss-damage', 'Boss damage', 'Шкода босам', '%', 'legendary'),
  stat('leader-defense', 'Leader defense', 'Захист лідера', '%', 'legendary', { recipient: 'leader' }),
  stat('summon-duration', 'Summoned time', 'Тривалість призову', 'seconds', 'legendary'),
  stat('chain', 'Chain hits', 'Кількість цілей ланцюга', 'count', 'legendary', { applicability: 'chain' }),
  stat('multishot', 'Multishot', 'Додаткова стріла', 'count', 'legendary', { applicability: 'archer-hero' }),
  stat('summoned-units', 'Summoned units', 'Кількість призваних істот', 'count', 'legendary'),
  stat('item-quality', 'Item quality', 'Якість предмета', '%', 'epic'),
  ...[
    ['bonus-gold', 'Bonus gold', 'Бонус золота'],
    ['bonus-exp', 'Bonus EXP', 'Бонус досвіду'],
    ['cooldown', 'Cooldown', 'Перезарядка'],
    ['damage', 'Damage', 'Шкода'],
    ['critical-chance', 'Critical chance', 'Шанс критичного удару'],
    ['defense', 'Defense', 'Захист'],
    ['archer-speed', 'Archer speed', 'Швидкість лучників'],
    ['hero-damage', 'Hero damage', 'Шкода героїв'],
    ['leader-summon-defense', 'Leader / summoned defense', 'Захист лідерів / призваних істот'],
    ['physical-mastery', 'Physical mastery', 'Майстерність фізичної шкоди'],
    ['colony-gold', 'Colony gold', 'Золото колоній'],
    ['colony-cooldown', 'Colony gold cooldown', 'Інтервал золота колоній'],
    ['fire-mastery', 'Fire mastery', 'Майстерність вогню'],
    ['ice-mastery', 'Ice mastery', 'Майстерність льоду'],
    ['archer-range', 'Archer range', 'Дальність лучників'],
    ['lightning-mastery', 'Lightning mastery', 'Майстерність блискавки'],
    ['poison-mastery', 'Poison mastery', 'Майстерність отрути'],
    ['critical-damage', 'Critical damage', 'Критична шкода'],
    ['perfect-gold', 'Perfect gold', 'Золото за ідеальну перемогу'],
    ['mimic-chance', 'Mimic chance', 'Шанс міміка'],
    ['mp-recovery', 'MP recovery', 'Відновлення мани']
  ].map(([id, en, uk]) => stat(`skill-${id}`, `${en} skill level`, `Рівень уміння: ${uk}`, 'level', 'epic', { fixedValue: 1 }))
];
// These properties and limits were supplied by the project owner, not the wiki.
const unique = (id, en, uk, maxValue, unit = '%', extra = {}) => ({ id: `u-${id}`, en, uk, maxValue, unit, tier: 'unique', source: U_PROPERTY_SOURCE, ...extra });
export const UNIQUE_PROPERTIES = [
  unique('archer-trio', 'Archer Trio', 'Тріо лучників', 30),
  unique('boss-hunter', 'Boss Hunter', 'Мисливець на босів', 50),
  unique('multiple-shot', 'Multiple Shot', 'Множинний постріл', 2, 'count'),
  unique('lightning-arrow-extra-hit', 'Lightning Arrow Extra Hit', 'Блискавична стріла: додатковий удар', 75),
  unique('lightning-arrow-pierce-chance', 'Lightning Arrow Pierce Chance', 'Блискавична стріла: шанс пробиття', 50, '%', { minValue: 10 }),
  unique('mp-steal', 'MP Steal', 'Викрадення мани', 1),
  unique('hp-steal', 'HP Steal', 'Викрадення здоров’я', 1),
  unique('elemental-fusion', 'Elemental Fusion', 'Злиття стихій', 50),
  unique('freeze', 'Freeze', 'Замороження', 1, 'seconds'),
  unique('meteor-burning-ground', 'Meteor burning ground', 'Метеор: палаюча земля', 25, '%/s'),
  unique('volcano-extra-cast', 'Volcano extra cast', 'Вулкан: додаткове застосування', 80),
  unique('earthquake-damage', 'Earthquake deals DMG', 'Землетрус: шкода', 600),
  unique('mp-on-repair', 'MP on Repair', 'Мана при ремонті', 25),
  unique('rampage', 'Rampage', 'Лють', 4, 'count'),
  unique('bombard', 'Bombard', 'Бомбардування', 4, 'count'),
  unique('cluster-burst', 'Cluster Burst', 'Касетний вибух', 50),
  unique('thunder-hammer-percent', 'Thunder Hammer', 'Громовий молот', 50),
  unique('thunder-hammer-count', 'Thunder Hammer', 'Громовий молот', 2, 'count'),
  unique('shock-wave', 'Shock Wave', 'Ударна хвиля', 1.5, 'seconds'),
  unique('best-offense', 'Best Offense', 'Найкращий напад', 10),
  unique('best-defense', 'Best Defense', 'Найкращий захист', 25),
  unique('black-powder', 'Black Powder', 'Чорний порох', 15),
  unique('poison-drone', 'Poison Drone', 'Отруйний дрон', 3, 'count'),
  unique('create-poison-drone-on-attack', 'Create Poison Drone on attack', 'Створення отруйного дрона при атаці', 25),
  unique('shadow-attack-extra-cast', 'Shadow Attack extra cast', 'Тіньова атака: додаткове застосування', 80),
  unique('water-slash', 'Water Slash', 'Водяний розріз', 3, 'count'),
  unique('water-blast', 'Water Blast', 'Водяний вибух', 2, 'count'),
  unique('water-spear', 'Water Spear', 'Водяний спис', 2, 'count'),
  unique('thor-targets-air', 'Thor targets air', 'Тор атакує повітряні цілі', null, 'effect', { fixedValue: true }),
  unique('sara-archer-trio', 'Sara gains Archer Trio skill', 'Сара отримує вміння «Тріо лучників»', 200),
  unique('fairy-small-worm-count', 'Fairy, Small Worm +1', 'Фея, малий черв’як +1', 1, 'count', { fixedValue: 1 }),
  unique('fairy-small-worm-percent', 'Fairy, Small Worm', 'Фея, малий черв’як', 25),
  unique('antlion', 'Antlion', 'Мурашиний лев', 50),
  unique('arrow-rain', 'Arrow Rain', 'Дощ стріл', 4, 'count'),
  unique('blizzard-air-damage', 'Blizzard air damage', 'Завірюха: шкода повітряним цілям', 100),
  unique('lightning-trap-trigger-on-attack', 'Lightning Trap trigger on attack', 'Спрацювання блискавичної пастки при атаці', 25),
  unique('create-lightning-trap-on-attack', 'Create Lightning Trap on attack', 'Створення блискавичної пастки при атаці', 5),
  unique('bomb-arrow', 'Bomb Arrow', 'Вибухова стріла', 30),
  unique('military-band-f-bonus-exp', 'Bonus Exp (Military Band(F))', 'Бонус досвіду (Military Band(F))', 15),
  unique('military-band-m-bonus-gold', 'Bonus Gold (Military Band(M))', 'Бонус золота (Military Band(M))', 5),
  unique('kraken-attack-count', 'Kraken Attack Count', 'Кількість атак кракена', 1, 'count', { fixedValue: 1 })
];
export const equipmentStat = id => [...EQUIPMENT_STATS, ...UNIQUE_PROPERTIES].find(s => s.id === id);
export const equipmentLabel = item => item[getLang() === 'uk' ? 'uk' : 'en'];
export const equipmentUnit = stat => ({ '%': '%', '%/s': getLang() === 'uk' ? '%/с' : '%/s', effect: getLang() === 'uk' ? 'ефект' : 'effect', flat: '+', seconds: getLang() === 'uk' ? 'с' : 's', count: '+', level: 'lvl' })[stat.unit];
export const supportsEquipment = unit => !!unit && (['hero', 'leader', 'tower'].includes(unit.kind) || unit.id === 'town-archers');
export const needsEquipmentUnlock = unit => unit?.kind === 'tower' || unit?.id === 'town-archers';
export const emptyEquipment = () => ({ unlocked: false, weapon: null, accessory: null });
export function allowedStats(rarity, unit) {
  return EQUIPMENT_STATS.filter(s => (s.tier === 'normal' || ['L', 'E'].includes(rarity) && s.tier === 'legendary' || rarity === 'E' && s.tier === 'epic') &&
    (!unit || !s.recipient || unit.kind === s.recipient) && (!unit || s.applicability !== 'archer-hero' || unit.kind === 'hero'));
}

// Preserve old U records without treating previously unverified lines as equipped bonuses.
export function migrateEquipmentState(state) {
  for (const profile of [state?.profile, ...(state?.snapshots ?? []).map(s => s?.profile)]) {
    for (const loadout of Object.values(profile?.equipment ?? {})) for (const slot of ['weapon', 'accessory']) {
      const item = loadout?.[slot];
      if (item?.rarity !== 'U' || Object.hasOwn(item, 'unique') || !Array.isArray(item.lines)) continue;
      const normal = [], archived = [];
      for (const line of item.lines) (equipmentStat(line?.statId)?.tier === 'normal' && normal.length < 3 ? normal : archived).push(line);
      item.lines = normal; item.unique = null;
      if (archived.length) item.legacyLines = [...(item.legacyLines ?? []), ...archived];
    }
  }
  return state;
}

const message = (en, uk) => getLang() === 'uk' ? uk : en;
export function validateEquipment(equipment, catalog = null) {
  if (equipment === undefined) return; // Existing v2 backups remain valid.
  const fail = () => { throw new Error(message('Invalid equipment: check unit, slot, rarity, runes and stat lines.', 'Некоректне спорядження: перевірте юніта, слот, рідкість, руни та рядки бонусів.')); };
  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  if (!record(equipment) || Object.keys(equipment).length > 500) fail();
  for (const [unitId, loadout] of Object.entries(equipment)) {
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(unitId) || ['constructor', 'prototype'].includes(unitId)) fail();
    const unit = catalog?.units.find(u => u.id === unitId);
    if (catalog && !supportsEquipment(unit)) fail();
    if (!record(loadout) || typeof loadout.unlocked !== 'boolean' || Object.keys(loadout).some(k => !['unlocked', 'weapon', 'accessory'].includes(k))) fail();
    const perUnitRunes = new Set();
    for (const slot of ['weapon', 'accessory']) {
      const item = loadout[slot];
      if (item === null) continue;
      // Type is optional legacy metadata; the editor records items by slot only.
      if (!record(item) || !RARITIES.includes(item.rarity) || !(item.type == null || (slot === 'weapon' ? WEAPON_TYPES.includes(item.type) : ACCESSORY_TYPES.includes(item.type) || item.type === 'jewelry')) ||
          !Array.isArray(item.lines) || item.lines.length > (LINE_LIMITS[item.rarity] ?? MAX_IMPORTED_LINES)) fail();
      // Missing/null means the level has not been recorded in this partial item.
      if (item.level != null && (!Number.isInteger(item.level) || item.level < 0 || item.level > MAX_EQUIPMENT_LEVEL)) fail();
      if (item.unique != null) {
        const s = UNIQUE_PROPERTIES.find(s => s.id === item.unique?.statId), value = item.unique?.value;
        if (item.rarity !== 'U' || !s || (s.unit === 'effect' ? value !== true : typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value < (s.minValue ?? 0) || value > s.maxValue ||
            s.unit === 'count' && !Number.isSafeInteger(value)) || s.fixedValue !== undefined && value !== s.fixedValue) fail();
      }
      if (item.rarity === 'U' && item.lines.length > 3) fail();
      validateItemRunes(item, slot, unitId, unit, perUnitRunes, fail);
      if (unit && needsEquipmentUnlock(unit) && !loadout.unlocked) fail();
      let normal = 0, legendary = 0, epic = 0;
      for (const line of item.lines) {
        if (!record(line)) fail();
        const s = equipmentStat(line.statId);
        if (!s || typeof line.value !== 'number' || !Number.isFinite(line.value) || line.value <= 0 || line.value > 1_000_000_000 ||
            (['flat', 'count', 'level'].includes(s.unit) && !Number.isSafeInteger(line.value)) || s.fixedValue !== undefined && line.value !== s.fixedValue) fail();
        if (s.tier === 'unique' || !allowedStats(item.rarity, unit).some(a => a.id === s.id)) fail();
        if (s.tier === 'normal') normal++;
        if (s.tier === 'legendary') legendary++;
        if (s.tier === 'epic') epic++;
      }
      if (legendary > (['L', 'E'].includes(item.rarity) ? 1 : 0) || epic > (item.rarity === 'E' ? 1 : 0) || normal + legendary > (item.rarity === 'E' ? 3 : LINE_LIMITS[item.rarity])) fail();
      if (item.legacyLines !== undefined) {
        if (!Array.isArray(item.legacyLines) || item.legacyLines.length > MAX_IMPORTED_LINES) fail();
        for (const line of item.legacyLines) {
          const s = equipmentStat(line?.statId);
          if (!s || s.tier === 'unique' || typeof line.value !== 'number' || !Number.isFinite(line.value) || line.value <= 0 || line.value > 1e9 ||
              ['flat', 'count', 'level'].includes(s.unit) && !Number.isSafeInteger(line.value) || s.fixedValue !== undefined && line.value !== s.fixedValue) fail();
        }
      }
    }
  }
}
