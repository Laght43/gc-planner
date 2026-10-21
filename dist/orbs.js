import { getLang } from './i18n.js';
import { EQUIPMENT_STATS } from './equipment.js';

export const ORB_MIN_LEVEL = 10_000;
export const ORB_GUIDE = 'https://www.youtube.com/watch?v=SMwF8y2KSf0';
export const ORB_BEGINNER_GUIDE = 'https://www.youtube.com/watch?v=E1Xm3NGcK0A';
const bonus = (id, en, uk, min, max, unit = '%') => ({ id, en, uk, min, max, unit });
const orb = (id, en, uk, color, bonuses, extra = {}) => ({ id, en, uk, color, bonuses, source: ORB_GUIDE, ...extra });
export const ORBS = [
  orb('power', 'Orb of Power', 'Орб сили', 'grey', [bonus('damage', 'Damage', 'Шкода', 10, 20)]),
  orb('agility', 'Orb of Agility', 'Орб спритності', 'grey', [bonus('attack-speed', 'Attack speed', 'Швидкість атаки', 20, 40)]),
  orb('luck', 'Orb of Luck', 'Орб удачі', 'grey', [bonus('critical-chance', 'Critical chance', 'Шанс критичного удару', 10, 25)]),
  orb('critical', 'Critical Orb', 'Критичний орб', 'grey', [bonus('critical-damage', 'Critical damage', 'Критична шкода', 50, 100)]),
  orb('physical', 'Physical Orb', 'Фізичний орб', 'grey', [bonus('damage', 'Damage', 'Шкода', 5, 15), bonus('attack-speed', 'Attack speed', 'Швидкість атаки', 20, 20)], { restriction: 'physical', source: 'https://www.youtube.com/watch?v=9SIEIu0TRX0&t=457' }),
  orb('cold', 'Cold Orb', 'Орб холоду', 'grey', [bonus('critical-chance', 'Critical chance', 'Шанс критичного удару', 15, 30)], { restriction: 'cold', source: 'https://www.youtube.com/watch?v=9SIEIu0TRX0&t=475' }),
  orb('lightning', 'Lightning Orb', 'Орб блискавки', 'grey', [bonus('attack-speed', 'Attack speed', 'Швидкість атаки', 30, 50)], { restriction: 'lightning' }),
  orb('fire', 'Fire Orb', 'Орб вогню', 'grey', [bonus('critical-damage', 'Critical damage', 'Критична шкода', 75, 125)], { restriction: 'fire', source: 'https://www.youtube.com/watch?v=0-BNayZewGk&t=243' }),
  orb('poison', 'Poison Orb', 'Орб отрути', 'grey', [bonus('damage', 'Damage', 'Шкода', 15, 25)], { restriction: 'poison' }),
  orb('crisis', 'Orb of Crisis', 'Орб кризи', 'grey', [bonus('damage', 'Damage while HP is below 50%', 'Шкода при HP нижче 50%', 50, 100)]),
  orb('sand', 'Sand Orb', 'Піщаний орб', 'grey', [bonus('cooldown-reset', 'Chance to reset skill cooldown on use', 'Шанс скинути перезарядку після застосування вміння', 5, 10)], { source: 'https://www.youtube.com/watch?v=SYdATfII0D0&t=376' }),
  orb('mana', 'Mana Orb', 'Орб мани', 'grey', [bonus('mp-recovery', 'MP restored as a share of spell cost', 'Відновлення мани від вартості закляття', 10, 50)], { source: `${ORB_BEGINNER_GUIDE}&t=600` }),
  orb('static', 'Static Orb', 'Статичний орб', 'grey', [bonus('hp-damage', 'Additional enemy HP damage; cannot lower HP below 50%; wave mode only', 'Додаткова шкода від HP ворога; не знижує HP нижче 50%; лише хвилі', 0.1, 1)], { source: 'https://www.youtube.com/watch?v=0-BNayZewGk&t=410' }),
  orb('frozen', 'Frozen Orb', 'Орб замороження', 'red', [bonus('targets', 'Ground monsters frozen for 3 seconds', 'Наземні монстри, заморожені на 3 секунди', 1, 5, 'count')], { source: `${ORB_BEGINNER_GUIDE}&t=720`, cooldown: 10 }),
  orb('flame', 'Flame Orb', 'Полум’яний орб', 'red', [bonus('meteor-damage', 'Meteor damage', 'Шкода метеора', 100, 300)], { source: `${ORB_BEGINNER_GUIDE}&t=750`, cooldown: 10 }),
  orb('cursed', 'Cursed Orb', 'Проклятий орб', 'red', [bonus('defense-reduction', 'Defense reduction: 5 monsters, 5 seconds', 'Зниження захисту: 5 монстрів, 5 секунд', 10, 40)], { source: `${ORB_GUIDE}&t=112`, cooldown: 10 }),
  ...EQUIPMENT_STATS.filter(s => s.unit === 'level').map(s => orb(`orb-${s.id}`, `Orb of Skill: ${s.en}`, `Орб уміння: ${s.uk}`, 'green', [bonus('skill-level', s.en, s.uk, 1, 1, 'level')], { source: `${ORB_BEGINNER_GUIDE}&t=900` }))
];
export const orbById = id => ORBS.find(o => o.id === id);
export const orbLabel = entry => entry[getLang() === 'uk' ? 'uk' : 'en'];
export const emptyOrbState = () => ({ inventory: {}, assignments: {}, unlocks: {} });
export const supportsOrb = unit => !!unit && (['hero', 'leader'].includes(unit.kind) || unit.id === 'town-archers' || unit.kind === 'tower' && !['tree', 'trophy', 'mirror'].includes(unit.id));
export const needsOrbUnlock = unit => unit?.id === 'town-archers' || unit?.kind === 'tower';
const msg = (en, uk) => getLang() === 'uk' ? uk : en;
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const validId = id => /^[a-z0-9][a-z0-9-]{0,79}$/.test(id) && !['constructor', 'prototype'].includes(id);
export function validateOrbState(profile, catalog = null) {
  if (profile.orbs === undefined) return;
  const state = profile.orbs;
  const fail = () => { throw new Error(msg('Invalid orb data or bonus outside its allowed range.', 'Некоректні дані орба або бонус поза дозволеним діапазоном.')); };
  if (!record(state) || !['inventory','assignments','unlocks'].every(k => record(state[k])) || Object.keys(state).some(k => !['inventory','assignments','unlocks'].includes(k)) ||
      Object.keys(state.inventory).length > ORBS.length || Object.keys(state.assignments).length > 500 || Object.keys(state.unlocks).length > 500) fail();
  for (const [id, item] of Object.entries(state.inventory)) {
    const definition = orbById(id);
    if (!definition || definition.pending || !record(item) || !record(item.values) || Object.keys(item.values).length !== definition.bonuses.length) fail();
    for (const b of definition.bonuses) {
      const value = item.values[b.id];
      if (typeof value !== 'number' || !Number.isFinite(value) || value < b.min || value > b.max || ['count','level'].includes(b.unit) && !Number.isInteger(value)) fail();
    }
  }
  for (const [id, enabled] of Object.entries(state.unlocks)) {
    const unit = catalog?.units.find(u => u.id === id);
    if (!validId(id) || typeof enabled !== 'boolean' || catalog && (!supportsOrb(unit) || !needsOrbUnlock(unit))) fail();
  }
  const used = new Set();
  for (const [unitId, orbId] of Object.entries(state.assignments)) {
    const unit = catalog?.units.find(u => u.id === unitId);
    if (!validId(unitId) || typeof orbId !== 'string' || !orbById(orbId) || !Object.hasOwn(state.inventory, orbId) || catalog && !supportsOrb(unit)) fail();
    if (!Number.isInteger(profile.levels[unitId]) || profile.levels[unitId] < ORB_MIN_LEVEL) throw new Error(msg('An orb requires unit level 10,000 or higher. Remove it before reducing the level.', 'Для орба потрібен рівень юніта від 10 000. Перед зниженням рівня зніміть орб.'));
    if (used.has(orbId)) throw new Error(msg('This orb is already equipped by another unit.', 'Цей орб уже надітий на іншого юніта.'));
    used.add(orbId);
    if (catalog && needsOrbUnlock(unit) && state.unlocks[unitId] !== true) throw new Error(msg('Confirm the orb slot skill-tree unlock for this unit.', 'Підтвердьте відкриття слота орба в дереві навичок для цього юніта.'));
  }
}

export function applyOrbDraft(profile, unitId, draft) {
  if (!profile.orbs && !draft.orbId && !draft.unlocked) return;
  const state = profile.orbs ??= emptyOrbState();
  delete state.assignments[unitId];
  if (draft.unlocked) state.unlocks[unitId] = true;
  else delete state.unlocks[unitId];
  if (draft.orbId) {
    state.inventory[draft.orbId] = { values: structuredClone(draft.values) };
    state.assignments[unitId] = draft.orbId;
  }
}
