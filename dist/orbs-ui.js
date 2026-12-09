import { getLang } from './i18n.js';
import { ORBS, ORB_MIN_LEVEL, orbById, orbLabel, supportsOrb, needsOrbUnlock } from './orbs.js';

const STRINGS = {
  en: {
    title: 'Orb', none: 'No orb', level: 'Unit level', locked: 'Requires unit level 10,000. Record the unit level on the Account page first.',
    unavailable: 'This unit has no orb slot.', unlock: 'I have activated this unit’s orb slot in the skill tree',
    unique: 'Each orb exists once. Unequipping keeps its recorded bonuses so you can give it to another unit.',
    grey: 'Grey — unit bonuses', red: 'Red — orb abilities', green: 'Green — global skill levels',
    value: 'Bonus', range: 'Allowed range', owned: 'Equipped by', pending: 'range not verified', source: 'In-game descriptions in video guide',
    restriction: 'Element required', physical: 'Physical', cold: 'Ice', lightning: 'Lightning', fire: 'Fire', poison: 'Poison',
    compatibility: 'Match the orb color and element to your in-game unit. Complete promotion-specific compatibility is not modeled yet.',
    cooldown: 'Base ability cooldown: 10 seconds. Cooldown modifiers are not calculated.',
    incomplete: 'Orbs with unverified roll ranges are disabled until the ranges are confirmed.'
  },
  uk: {
    title: 'Орб', none: 'Без орба', level: 'Рівень юніта', locked: 'Потрібен рівень юніта 10 000. Спочатку вкажіть його на сторінці «Акаунт».',
    unavailable: 'Цей юніт не має слота орба.', unlock: 'Я відкрив слот орба цього юніта в дереві навичок',
    unique: 'Кожен орб є в одному екземплярі. Після зняття його бонуси зберігаються, щоб надягнути його на іншого юніта.',
    grey: 'Сірі — бонуси юніта', red: 'Червоні — вміння орба', green: 'Зелені — загальні рівні вмінь',
    value: 'Бонус', range: 'Дозволений діапазон', owned: 'Надітий на', pending: 'діапазон не підтверджено', source: 'Ігрові описи у відеогайді',
    restriction: 'Потрібна стихія', physical: 'Фізична', cold: 'Лід', lightning: 'Блискавка', fire: 'Вогонь', poison: 'Отрута',
    compatibility: 'Звіряйте колір і стихію орба з юнітом у грі. Повна сумісність із кожною гілкою підвищення поки не змодельована.',
    cooldown: 'Базова перезарядка вміння: 10 секунд. Модифікатори перезарядки не розраховуються.',
    incomplete: 'Орби з непідтвердженими діапазонами недоступні до їх перевірки.'
  }
};
export function createOrbEditor({ getProfile, getCatalog, escape: esc }) {
  let unitId = '', draft = null, original = '';
  const s = () => STRINGS[getLang()];
  const unit = () => getCatalog().units.find(u => u.id === unitId);
  function load(id) {
    unitId = id;
    const p = getProfile(), orbId = p.orbs?.assignments[id] ?? null;
    draft = { orbId, values: structuredClone(p.orbs?.inventory[orbId]?.values ?? {}), unlocked: p.orbs?.unlocks[id] === true };
    original = JSON.stringify(draft);
  }
  function capture(data) {
    if (!draft || !supportsOrb(unit())) return;
    draft.unlocked = needsOrbUnlock(unit()) && data.get('orb:unlocked') === 'on';
    const next = data.get('orb:id');
    if (next !== null && (next || null) !== draft.orbId) {
      draft.orbId = next || null;
      draft.values = structuredClone(getProfile().orbs?.inventory[next]?.values ?? {});
      for (const b of orbById(next)?.bonuses ?? []) if (b.min === b.max) draft.values[b.id] = b.min;
      return;
    }
    for (const b of orbById(draft.orbId)?.bonuses ?? []) {
      const raw = data.get(`orb:value:${b.id}`);
      draft.values[b.id] = b.min === b.max ? b.min : raw === null || !String(raw).trim() ? null : Number(String(raw).trim().replace(',', '.'));
    }
  }
  function render() {
    const text = s(), u = unit(), p = getProfile();
    if (!supportsOrb(u)) return `<section class="panel orb-panel"><h2>${text.title}</h2><p class="muted">${text.unavailable}</p></section>`;
    const level = p.levels[unitId], unlocked = Number.isInteger(level) && level >= ORB_MIN_LEVEL;
    const active = orbById(draft.orbId);
    return `<section class="panel orb-panel"><div class="section-heading"><h2>${text.title}</h2><span class="mini-tag">${text.level}: ${level ?? '—'} / 10 000</span></div>
      ${!unlocked ? `<p class="notice amber-note">${text.locked}</p>` : ''}
      ${needsOrbUnlock(u) ? `<label class="checkbox-label"><input name="orb:unlocked" type="checkbox" data-equipment-refresh ${draft.unlocked ? 'checked' : ''}>${text.unlock}</label>` : ''}
      <label>${text.title}<select name="orb:id" data-equipment-refresh ${!unlocked ? 'disabled' : ''}><option value="" ${!draft.orbId ? 'selected' : ''}>${text.none}</option>
      ${['grey','red','green'].map(color => `<optgroup label="${text[color]}">${ORBS.filter(o => o.color === color).map(o => {
        const ownerId = Object.entries(p.orbs?.assignments ?? {}).find(([id, orbId]) => id !== unitId && orbId === o.id)?.[0];
        const owner = getCatalog().units.find(u => u.id === ownerId)?.name ?? ownerId;
        return `<option value="${o.id}" ${draft.orbId === o.id ? 'selected' : ''} ${ownerId || o.pending ? 'disabled' : ''}>${esc(orbLabel(o))}${ownerId ? ` — ${text.owned}: ${esc(owner)}` : ''}${o.pending ? ` — ${text.pending}` : ''}</option>`;
      }).join('')}</optgroup>`).join('')}</select></label>
      ${active ? `${active.restriction ? `<p class="muted">${text.restriction}: ${text[active.restriction]}</p>` : ''}
        <div class="form-grid">${active.bonuses.map(b => `<label>${esc(orbLabel(b))} (${b.unit === 'level' ? 'lvl' : b.unit === 'count' ? '+' : '%'})<input name="orb:value:${b.id}" type="number" min="${b.min}" max="${b.max}" step="${['count','level'].includes(b.unit) ? '1' : 'any'}" value="${draft.values[b.id] ?? ''}" ${b.min === b.max ? 'readonly' : ''} required><small class="muted">${text.range}: ${b.min}–${b.max}</small></label>`).join('')}</div>
        ${active.cooldown ? `<p class="muted">${text.cooldown}</p>` : ''}
        <a href="${esc(active.source)}" target="_blank" rel="noopener noreferrer">${text.source} ↗</a>` : ''}
      <p class="muted">${text.unique}</p><p class="muted">${text.compatibility}</p>${ORBS.some(o => o.pending) ? `<small class="muted">${text.incomplete}</small>` : ''}
    </section>`;
  }
  return { load, capture, render, getDraft: () => structuredClone(draft), hasChanges: () => draft !== null && JSON.stringify(draft) !== original, markSaved: () => { original = JSON.stringify(draft); } };
}
