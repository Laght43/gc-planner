import { getLang } from './i18n.js';

// Rune list, ranges and limits were supplied by the project owner on 2026-12-15.
export const RUNE_SOURCE = 'user-provided:runes:2026-12-15';
export const MAX_RUNE_SOCKETS = 2;
export const RUNE_DUNGEONS = {
  beginner: { en: 'Beginner Dungeon (1–20)', uk: 'Підземелля новачка (1–20)' },
  intermediate: { en: 'Intermediate Dungeon (21–36)', uk: 'Середнє підземелля (21–36)' },
  expert: { en: 'Expert Dungeon (37–54)', uk: 'Експертне підземелля (37–54)' }
};
// Weapon types the owner named next to unit-specific runes. Other units are unknown, not inferred.
export const KNOWN_UNIT_WEAPONS = {
  voodoo: 'sword', 'bazooka-man': 'sword', assassin: 'sword', elizabeth: 'sword',
  windy: 'staff', 'fire-mage': 'staff', 'ice-mage': 'staff', succubus: 'staff', 'lightning-mage': 'staff',
  goblin: 'hammer', poseidon: 'hammer', zeus: 'hammer', 'town-archers': 'bow'
};
// Without the matching rune, towers and Town Archers wear at most S items.
export const RUNE_FREE_RARITIES = ['B', 'A', 'S'];

const rune = (dungeon, id, en, uk, unit, min, max, limit = null, extra = {}) => ({ id: `rune-${id}`, dungeon, en, uk, unit, min, max, limit, source: RUNE_SOURCE, ...extra });
const skill = (dungeon, id, en, uk) => rune(dungeon, `skill-${id}`, `${en} skill LV +1`, `Рівень уміння: ${uk} +1`, 'level', 1, 1, 'deck', { fixedValue: 1 });
const forUnit = (dungeon, id, en, uk, unit, min, max, target, weaponType, extra = {}) => rune(dungeon, id, en, uk, unit, min, max, 'unit', { target, weaponType, slots: ['weapon'], ...extra });

export const RUNES = [
  skill('beginner', 'damage', 'Damage', 'Шкода'),
  skill('beginner', 'hero-damage', 'Hero damage', 'Шкода героїв'),
  rune('beginner', 'boss-damage', 'Boss damage', 'Шкода босам', '%', 1, 15),
  rune('beginner', 'damage-flat', 'Damage', 'Шкода', 'flat', 1, 50),
  skill('beginner', 'defense', 'Defense', 'Захист'),
  skill('beginner', 'unit-defense', 'Unit defense', 'Захист юнітів'),
  skill('beginner', 'colony-gold', 'Colony gold', 'Золото колоній'),
  skill('beginner', 'colony-cooldown', 'Colony cooldown', 'Перезарядка колоній'),
  skill('beginner', 'mp-recovery', 'MP recovery', 'Відновлення мани'),
  skill('beginner', 'archer-speed', 'Archer speed', 'Швидкість лучників'),
  skill('beginner', 'archer-range', 'Archer range', 'Дальність лучників'),
  skill('beginner', 'bonus-exp', 'Bonus EXP', 'Бонус досвіду'),
  rune('beginner', 'attack-speed', 'Attack speed', 'Швидкість атаки', '%', 1, 10),
  rune('beginner', 'poison-power', 'Poison power', 'Сила отрути', 'count', 1, 1, null, { fixedValue: 1 }),
  rune('beginner', 'bonus-exp', 'Bonus EXP', 'Бонус досвіду', '%', 1, 10, 'deck'),
  skill('beginner', 'bonus-gold', 'Bonus gold', 'Бонус золота'),
  skill('beginner', 'perfect-gold', 'Perfect gold', 'Золото за ідеальну перемогу'),
  skill('beginner', 'mimic-chance', 'Mimic chance', 'Шанс міміка'),
  rune('beginner', 'mp-cost', 'MP cost', 'Витрати мани', '%', 1, 20),
  rune('beginner', 'gold-per-hit', 'Gold per hit', 'Золото за удар', 'flat', 1, 30),

  skill('intermediate', 'poison-mastery', 'Poison mastery', 'Майстерність отрути'),
  forUnit('intermediate', 'poison-dart', 'Poison Dart', 'Отруйний дротик', 'count', 1, 2, 'voodoo', 'sword'),
  forUnit('intermediate', 'poison-cloud-dot-duration', 'Poison Cloud DoT duration', 'Тривалість шкоди отруйної хмари', 'decimal', -2, 2, 'voodoo', 'sword'),
  skill('intermediate', 'fire-mastery', 'Fire mastery', 'Майстерність вогню'),
  rune('intermediate', 'damage-percent', 'Damage', 'Шкода', '%', 1, 5),
  forUnit('intermediate', 'tornado', 'Tornado', 'Торнадо', 'count', 1, 1, 'windy', 'staff', { fixedValue: 1 }),
  forUnit('intermediate', 'tnt-damage', 'TNT damage', 'Шкода TNT', '%', 1, 50, 'goblin', 'hammer'),
  forUnit('intermediate', 'cluster-shot', 'Cluster Shot', 'Касетний постріл', 'count', 1, 2, 'bazooka-man', 'sword'),
  skill('intermediate', 'physical-mastery', 'Physical mastery', 'Майстерність фізичної шкоди'),
  rune('intermediate', 'summoned-hp', 'Summoned HP', 'HP призваних істот', '%', 1, 10),
  rune('intermediate', 'skill-duration', 'Skill duration', 'Тривалість уміння', 'decimal', 0.1, 0.2),
  forUnit('intermediate', 'slash', 'Slash', 'Розріз', 'count', 1, 1, 'assassin', 'sword', { fixedValue: 1 }),
  skill('intermediate', 'lightning-mastery', 'Lightning mastery', 'Майстерність блискавки'),
  skill('intermediate', 'ice-mastery', 'Ice mastery', 'Майстерність льоду'),
  forUnit('intermediate', 'ice-meteor', 'Ice Meteor', 'Крижаний метеор', 'effect', null, null, 'fire-mage', 'staff', { fixedValue: true }),
  forUnit('intermediate', 'water-blast-damage', 'Water Blast damage', 'Шкода водяного вибуху', '%', 1, 250, 'poseidon', 'hammer'),

  skill('expert', 'critical-chance', 'Crit chance', 'Шанс критичного удару'),
  rune('expert', 'fire-damage', 'Fire damage', 'Шкода вогнем', '%', 1, 7.5),
  rune('expert', 'lightning-damage', 'Lightning damage', 'Шкода блискавкою', '%', 1, 7.5),
  rune('expert', 'cold-damage', 'Cold damage', 'Шкода холодом', '%', 1, 7.5),
  rune('expert', 'poison-damage', 'Poison damage', 'Шкода отрутою', '%', 1, 7.5),
  rune('expert', 'physical-damage', 'Physical damage', 'Фізична шкода', '%', 1, 7.5),
  rune('expert', 'critical-damage', 'Crit damage', 'Критична шкода', '%', 1, 10),
  forUnit('expert', 'freeze-damage', 'Freeze damage', 'Шкода замороження', '%', 1, 300, 'ice-mage', 'staff'),
  forUnit('expert', 'honey-trap-insta-kill', 'Honey Trap insta-kill chance', 'Медова пастка: шанс миттєвого вбивства', '%', 10, 20, 'succubus', 'staff'),
  forUnit('expert', 'thunder-storm', 'Thunder Storm', 'Грозова буря', 'count', 1, 2, 'lightning-mage', 'staff'),
  forUnit('expert', 'thunder-bolt', 'Thunder Bolt', 'Громовий удар', 'count', 1, 2, 'zeus', 'hammer'),
  rune('expert', 'equip-towers', 'Can be equipped to towers', 'Можна надіти на вежі', 'effect', null, null, null, { fixedValue: true, grants: 'tower' }),
  skill('expert', 'cooldown', 'Cooldown', 'Перезарядка'),
  rune('expert', 'own-bonus-gold', 'Own bonus gold', 'Власний бонус золота', '%', 1, 5),
  rune('expert', 'bonus-gold', 'Bonus gold', 'Бонус золота', '%', 1, 5, 'deck'),
  forUnit('expert', 'kraken', 'Kraken', 'Кракен', 'count', 1, 2, 'elizabeth', 'sword'),
  forUnit('expert', 'kraken-pistol-chance', 'Chance to summon a Kraken on pistol attacks', 'Шанс призвати кракена при пострілі з пістоля', '%', 1, 10, 'elizabeth', 'sword'),
  rune('expert', 'equip-town-archers', 'Can be equipped to Town Archers', 'Можна надіти на міських лучників', 'effect', null, null, null,
    { fixedValue: true, grants: 'town-archers', weaponType: 'bow', slots: ['weapon', 'accessory'] })
];

const lang = () => getLang() === 'uk' ? 'uk' : 'en';
export const runeById = id => RUNES.find(r => r.id === id);
export const runeLabel = r => r[lang()];
export const dungeonLabel = id => RUNE_DUNGEONS[id]?.[lang()] ?? id;
export const runeUnitLabel = r => ({ '%': '%', flat: '+', count: '+', decimal: '+', level: 'lvl', effect: lang() === 'uk' ? 'ефект' : 'effect' })[r.unit];
export const isIntegerRune = r => ['flat', 'count', 'level'].includes(r.unit);
const unitName = (id, catalog) => catalog?.units?.find(u => u.id === id)?.name ?? id;
/** "Voodoo, Sword" style note for runes tied to one unit or item type. */
export function runeScope(r, catalog = null) {
  const weapon = { sword: ['Sword', 'Меч'], staff: ['Staff', 'Посох'], hammer: ['Hammer', 'Молот'], bow: ['Bow', 'Лук'] }[r.weaponType]?.[lang() === 'uk' ? 1 : 0];
  if (r.target) return `${unitName(r.target, catalog)}, ${weapon}`;
  if (r.grants === 'town-archers') return `${weapon}, ${lang() === 'uk' ? 'аксесуар' : 'accessory'}`;
  return '';
}
export const runeGrantFor = unit => unit?.kind === 'tower' ? 'tower' : unit?.id === 'town-archers' ? 'town-archers' : null;

/** Whether the rune can sit in this slot of this unit's item. Unknown weapon types are allowed, not guessed. */
export function runeFitsSlot(r, slot, unitId) {
  if (r.slots && !r.slots.includes(slot)) return false;
  if (slot !== 'weapon' || !r.weaponType) return true;
  const known = KNOWN_UNIT_WEAPONS[unitId];
  return !known || known === r.weaponType;
}
/** The rune is placed correctly but gives nothing on this unit. */
export function runeInactive(r, unit) {
  if (r.target) return unit?.id !== r.target;
  if (r.grants) return runeGrantFor(unit) !== r.grants;
  return false;
}
/** Towers and TA wear above-S items only with the matching rune. Items without a runes record stay unknown. */
export function missingGrantRune(item, unit) {
  const grant = runeGrantFor(unit);
  if (!grant || !item || RUNE_FREE_RARITIES.includes(item.rarity) || !Array.isArray(item.runes)) return false;
  return !item.runes.some(entry => runeById(entry?.runeId)?.grants === grant);
}
export function validRuneValue(r, value) {
  if (r.unit === 'effect') return value === true;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < r.min || value > r.max) return false;
  if (isIntegerRune(r) && !Number.isSafeInteger(value)) return false;
  if (r.unit === 'decimal' && r.min < 0 && value === 0) return false;
  return r.fixedValue === undefined || value === r.fixedValue;
}

/** Validates one item's runes; returns nothing or throws via fail(). `perUnit` collects unit-limited runes across both slots. */
export function validateItemRunes(item, slot, unitId, unit, perUnit, fail) {
  if (item.runes === undefined) return;
  if (!Array.isArray(item.runes) || item.runes.length > MAX_RUNE_SOCKETS) fail();
  for (const entry of item.runes) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) || Object.keys(entry).some(k => !['runeId', 'value'].includes(k))) fail();
    const r = runeById(entry.runeId);
    if (!r || !validRuneValue(r, entry.value) || !runeFitsSlot(r, slot, unitId)) fail();
    // A unit's two items always enter a deck together, so deck-limited runes cannot repeat on one unit either.
    if (r.limit) { if (perUnit.has(r.id)) fail(); perUnit.add(r.id); }
  }
  if (unit && missingGrantRune(item, unit)) fail();
}

/** Deck-limited runes worn more than once by the given units (the active build). */
export function deckRuneConflicts(equipment, unitIds) {
  const seen = new Map();
  for (const unitId of unitIds) for (const slot of ['weapon', 'accessory']) for (const entry of equipment?.[unitId]?.[slot]?.runes ?? []) {
    const r = runeById(entry?.runeId);
    if (r?.limit !== 'deck') continue;
    seen.set(r.id, [...(seen.get(r.id) ?? []), unitId]);
  }
  return [...seen].filter(([, owners]) => owners.length > 1).map(([runeId, owners]) => ({ runeId, unitIds: [...new Set(owners)] }));
}
