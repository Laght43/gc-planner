import { getLang } from './i18n.js';
import { createOrbEditor } from './orbs-ui.js';
import { RARITIES, WEAPON_TYPES, ACCESSORY_TYPES, LINE_LIMITS, MAX_IMPORTED_LINES, MAX_EQUIPMENT_LEVEL, EQUIPMENT_SOURCE, UNIQUE_PROPERTIES, equipmentStat, equipmentLabel, equipmentUnit,
  supportsEquipment, needsEquipmentUnlock, emptyEquipment, allowedStats, validateEquipment } from './equipment.js';

const STRINGS = {
  en: {
    title: 'Equipment', sub: 'Record weapons, accessories, orbs and their bonuses for each unit.', unit: 'Unit',
    weapon: 'Weapon', accessory: 'Accessory', type: 'Type', rarity: 'Rarity', level: 'Item level', unknownLevel: 'Not recorded', stat: 'Bonus', value: 'Value',
    addItem: 'Equip item', removeItem: 'Remove item', addLine: '+ Add bonus', removeLine: 'Remove bonus', empty: 'Nothing equipped',
    save: 'Save equipment', cancel: 'Discard changes', choose: 'Select bonus…', saved: 'Equipment saved.',
    leave: 'Discard unsaved equipment changes?', unlock: 'I have unlocked item slots for this unit in the game',
    unlockHelp: 'TA and tower unlock requirements are not verified by the cited wiki. Confirm availability in your game; the planner does not infer it from unit level.',
    unlockFirst: 'Confirm that item slots are unlocked before equipping items.',
    source: 'Wiki: Hero Items', note: 'Enter the values displayed on the item. Percentage values use 20 for 20%. Cooldown reductions use a positive magnitude. Bonuses are recorded separately; build power is not calculated yet.',
    rules: 'Wiki limits: B — 1 line; A/S — 2; L — 3; E — 3 base lines + 1 epic. Up to one legendary line for L/E. Repeated normal bonuses are allowed.',
    uNote: 'U: 3 normal bonuses + 1 unique property, using the list supplied by the project owner. These U rules have not been independently verified against the wiki.',
    unique: 'Unique property', chooseUnique: 'Select unique property…', fixedEffect: 'Fixed effect — no numeric value', maximum: 'Maximum',
    removeUnique: 'Remove unique property', legacy: 'Archived lines from the previous U format (not equipped bonuses)',
    uniqueOnlyU: 'Unique properties require U rarity. Remove the property before saving a lower rarity.',
    compatibility: 'The wiki lists sword, bow, staff and hammer and one universal jewelry slot. Unit-specific weapon compatibility is not fully documented here: select the type shown in your game.',
    partial: 'You can save a partially recorded item and finish its bonus lines later.', lines: 'Bonus lines',
    normal: 'Normal', legendary: 'Legendary', epic: 'Epic', chain: 'Applies to units using chain attacks.',
    multishot: 'Archer heroes only; does not apply to every archer ability.',
    sword: 'Sword', bow: 'Bow', staff: 'Staff', hammer: 'Hammer', ring: 'Ring', earring: 'Earring', necklace: 'Necklace', bracelet: 'Bracelet', chooseType: 'Select type…',
    active: 'In active build', other: 'Other units', noUnits: 'No equipment units in the catalog.'
  },
  uk: {
    title: 'Спорядження', sub: 'Зброя, аксесуар, орб та їхні бонуси для кожного юніта.', unit: 'Юніт',
    weapon: 'Зброя', accessory: 'Аксесуар', type: 'Тип', rarity: 'Рідкість', level: 'Рівень предмета', unknownLevel: 'Не вказано', stat: 'Бонус', value: 'Значення',
    addItem: 'Додати предмет', removeItem: 'Прибрати предмет', addLine: '+ Додати бонус', removeLine: 'Видалити бонус', empty: 'Нічого не споряджено',
    save: 'Зберегти спорядження', cancel: 'Скасувати зміни', choose: 'Оберіть бонус…', saved: 'Спорядження збережено.',
    leave: 'Скасувати незбережені зміни спорядження?', unlock: 'Я відкрив слоти предметів для цього юніта у грі',
    unlockHelp: 'Умови відкриття слотів TA та веж не підтверджені наведеною вікі. Перевірте доступність у грі; планер не визначає її за рівнем юніта.',
    unlockFirst: 'Перед додаванням предметів підтвердьте, що слоти вже відкриті.',
    source: 'Вікі: Hero Items', note: 'Вводьте значення, показані на предметі. Для 20% введіть 20. Скорочення перезарядки вводьте додатним числом. Бонуси зберігаються окремо; загальна сила білду поки не розраховується.',
    rules: 'Ліміти вікі: B — 1 рядок; A/S — 2; L — 3; E — 3 базові рядки + 1 епічний. Для L/E до одного легендарного рядка. Звичайні бонуси можуть повторюватися.',
    uNote: 'U: 3 звичайні бонуси + 1 унікальна властивість за списком власника проєкту. Ці правила U ще не перевірені незалежно за вікі.',
    unique: 'Унікальна властивість', chooseUnique: 'Оберіть унікальну властивість…', fixedEffect: 'Фіксований ефект — без числового значення', maximum: 'Максимум',
    removeUnique: 'Прибрати унікальну властивість', legacy: 'Архівні рядки попереднього формату U (не є активними бонусами)',
    uniqueOnlyU: 'Унікальні властивості доступні лише для U. Перед збереженням нижчої рідкості приберіть властивість.',
    compatibility: 'Вікі описує меч, лук, посох, молот та один універсальний слот прикраси. Сумісність типів зброї з кожним юнітом тут документована не повністю: оберіть тип із вашої гри.',
    partial: 'Можна зберегти частково записаний предмет і доповнити рядки пізніше.', lines: 'Рядки бонусів',
    normal: 'Звичайні', legendary: 'Легендарні', epic: 'Епічні', chain: 'Для юнітів із ланцюговими атаками.',
    multishot: 'Лише для героїв-лучників; діє не на всі їхні вміння.',
    sword: 'Меч', bow: 'Лук', staff: 'Посох', hammer: 'Молот', ring: 'Каблучка', earring: 'Сережка', necklace: 'Намисто', bracelet: 'Браслет', chooseType: 'Оберіть тип…',
    active: 'В активному білді', other: 'Інші юніти', noUnits: 'У каталозі немає юнітів зі спорядженням.'
  }
};
export const equipmentText = () => STRINGS[getLang()];

export function createEquipmentEditor({ getCatalog, getProfile, getActiveIds, onSave, escape: esc }) {
  let selected = '', draft = null, original = '', error = '';
  const orbEditor = createOrbEditor({ getProfile, getCatalog, escape: esc });
  const getUnit = () => getCatalog().units.find(u => u.id === selected);
  function load(id) {
    selected = id;
    draft = structuredClone(getProfile().equipment?.[id] ?? emptyEquipment());
    for (const slot of ['weapon', 'accessory']) if (draft[slot] && draft[slot].level === undefined) draft[slot].level = null;
    if (draft.accessory?.type === 'jewelry') draft.accessory.type = null;
    orbEditor.load(id);
    original = JSON.stringify(draft); error = '';
  }
  function capture() {
    const form = document.querySelector('#equipment-form');
    if (!form || !draft) return;
    const data = new FormData(form);
    orbEditor.capture(data);
    draft.unlocked = data.get('unlocked') === 'on';
    for (const slot of ['weapon', 'accessory']) {
      const item = draft[slot];
      if (!item) continue;
      item.type = data.get(`${slot}:type`) || null;
      item.rarity = data.get(`${slot}:rarity`);
      const level = data.get(`${slot}:level`);
      item.level = level === null || !String(level).trim() ? null : Number(level);
      item.lines.forEach((line, i) => {
        line.statId = data.get(`${slot}:stat:${i}`);
        const raw = data.get(`${slot}:value:${i}`);
        line.value = raw === null || !String(raw).trim() ? null : Number(String(raw).trim().replace(',', '.'));
      });
      const uniqueId = data.get(`${slot}:unique-stat`);
      if (uniqueId !== null) {
        const property = UNIQUE_PROPERTIES.find(p => p.id === uniqueId);
        const raw = data.get(`${slot}:unique-value`);
        item.unique = uniqueId ? { statId: uniqueId, value: property?.fixedValue ?? (raw === null || !String(raw).trim() ? null : Number(String(raw).trim().replace(',', '.'))) } : null;
      }
    }
  }
  function hasChanges() { capture(); return draft !== null && (JSON.stringify(draft) !== original || orbEditor.hasChanges()); }
  function discard() { draft = null; error = ''; }
  function select(id) {
    if (!supportsEquipment(getCatalog().units.find(u => u.id === id))) return;
    if (selected !== id && hasChanges() && !confirm(equipmentText().leave)) return;
    load(id);
  }
  const option = (value, label, current) => `<option value="${esc(value)}" ${current === value ? 'selected' : ''}>${esc(label)}</option>`;
  function uniquePanel(slot, item) {
    if (item.rarity !== 'U' && item.unique == null) return '';
    const s = equipmentText(), property = UNIQUE_PROPERTIES.find(p => p.id === item.unique?.statId);
    return `<div class="equipment-unique"><h3>${s.unique} <span class="muted">${item.unique ? 1 : 0} / 1</span></h3>
      ${item.rarity !== 'U' ? `<p class="notice amber-note">${s.uniqueOnlyU}</p>` : ''}
      <label>${s.unique}<select name="${slot}:unique-stat" data-equipment-refresh>${option('', s.chooseUnique, item.unique?.statId ?? '')}${UNIQUE_PROPERTIES.map(p => option(p.id, `${equipmentLabel(p)} (${equipmentUnit(p)})`, item.unique?.statId)).join('')}</select></label>
      ${property ? property.unit === 'effect' ? `<p class="muted">${s.fixedEffect}</p>` : `<label>${s.value} (${equipmentUnit(property)})<input name="${slot}:unique-value" type="number" min="${property.fixedValue ?? property.minValue ?? (property.unit === 'count' ? 1 : '0.000001')}" max="${property.maxValue}" step="${property.unit === 'count' ? 1 : 'any'}" value="${item.unique.value ?? ''}" ${property.fixedValue !== undefined ? 'readonly' : ''} required></label><small class="muted">${s.maximum}: +${property.maxValue} ${equipmentUnit(property)}</small>` : ''}
      ${item.unique ? `<button type="button" class="text-button equipment-link" data-action="equipment-remove-unique" data-slot="${slot}">${s.removeUnique}</button>` : ''}
    </div>`;
  }
  function slotPanel(slot) {
    const s = equipmentText(), item = draft[slot], unit = getUnit();
    const locked = needsEquipmentUnlock(unit) && !draft.unlocked;
    if (!item) return `<section class="panel equipment-slot"><h2>${s[slot]}</h2><p class="muted">${s.empty}</p><button class="button secondary" type="button" data-action="equipment-add-item" data-slot="${slot}" ${locked ? 'disabled' : ''}>${s.addItem}</button></section>`;
    const stats = allowedStats(item.rarity, unit);
    const limit = item.rarity === 'U' ? 3 : LINE_LIMITS[item.rarity];
    return `<section class="panel equipment-slot"><div class="section-heading"><h2>${s[slot]}</h2><button class="text-button" type="button" data-action="equipment-remove-item" data-slot="${slot}">${s.removeItem}</button></div>
      <div class="form-grid"><label>${s.type}<select name="${slot}:type">${slot === 'accessory' ? option('', s.chooseType, item.type ?? '') : ''}${(slot === 'weapon' ? WEAPON_TYPES : ACCESSORY_TYPES).map(type => option(type, s[type], item.type)).join('')}</select></label>
      <label>${s.rarity}<select name="${slot}:rarity" data-equipment-refresh>${RARITIES.map(r => option(r, r, item.rarity)).join('')}</select></label>
      <label>${s.level} (0–${MAX_EQUIPMENT_LEVEL})<input name="${slot}:level" type="number" min="0" max="${MAX_EQUIPMENT_LEVEL}" step="1" value="${item.level ?? ''}" placeholder="${s.unknownLevel}"></label></div>
      ${item.rarity === 'U' ? `<p class="notice amber-note">${s.uNote}</p>` : ''}
      <h3>${s.lines} <span class="muted">${item.lines.length}${limit === null ? '' : ` / ${limit}`}</span></h3>
      <div class="equipment-lines">${item.lines.map((line, i) => {
        const stat = equipmentStat(line.statId);
        return `<div class="equipment-line"><label>${s.stat} ${i + 1}<select name="${slot}:stat:${i}" data-equipment-refresh required>${option('', s.choose, line.statId)}
          ${stat && !stats.includes(stat) ? option(stat.id, `${equipmentLabel(stat)} (${equipmentUnit(stat)})`, line.statId) : ''}
          ${['normal', 'legendary', 'epic'].map(tier => `<optgroup label="${s[tier]}">${stats.filter(a => a.tier === tier).map(a => option(a.id, `${equipmentLabel(a)} (${equipmentUnit(a)})`, line.statId)).join('')}</optgroup>`).join('')}</select></label>
          <label>${s.value}${stat ? ` (${equipmentUnit(stat)})` : ''}<input name="${slot}:value:${i}" type="number" min="${stat?.fixedValue ?? (stat && ['flat', 'count', 'level'].includes(stat.unit) ? 1 : '0.000001')}" max="${stat?.fixedValue ?? '1000000000'}" step="${stat && ['flat', 'count', 'level'].includes(stat.unit) ? '1' : 'any'}" value="${line.value ?? ''}" required></label>
          <button class="icon-button" type="button" data-action="equipment-remove-line" data-slot="${slot}" data-index="${i}" aria-label="${s.removeLine} ${i + 1}">×</button>
          ${stat?.applicability ? `<small class="muted equipment-line-help">${s[stat.applicability === 'chain' ? 'chain' : 'multishot']}</small>` : ''}
        </div>`;
      }).join('')}</div>
      <button type="button" class="button secondary" data-action="equipment-add-line" data-slot="${slot}" ${item.lines.length >= (limit ?? MAX_IMPORTED_LINES) ? 'disabled' : ''}>${s.addLine}</button>
      ${uniquePanel(slot, item)}
      ${item.legacyLines?.length ? `<details><summary>${s.legacy}</summary>${item.legacyLines.map((line, i) => `<p>${esc(equipmentLabel(equipmentStat(line.statId)))}: ${line.value} ${equipmentUnit(equipmentStat(line.statId))} <button type="button" class="text-button" data-action="equipment-remove-legacy-line" data-slot="${slot}" data-index="${i}">${s.removeLine}</button></p>`).join('')}</details>` : ''}
    </section>`;
  }
  function render() {
    const s = equipmentText(), units = getCatalog().units.filter(u => supportsEquipment(u) && (u.enabled || getProfile().equipment?.[u.id]));
    if (!units.length) return `<div class="empty">${s.noUnits}</div>`;
    if (!draft || !units.some(u => u.id === selected)) load(units.find(u => getActiveIds().includes(u.id))?.id ?? units[0].id);
    const active = getActiveIds();
    return `<div class="page-heading"><div><div class="eyebrow">GC PLANNER</div><h1>${s.title}</h1><p>${s.sub}</p></div></div>
      <section class="panel equipment-selector"><label>${s.unit}<select id="equipment-unit">${[[true, s.active], [false, s.other]].map(([inBuild, label]) => `<optgroup label="${label}">${units.filter(u => active.includes(u.id) === inBuild).map(u => option(u.id, u.name, selected)).join('')}</optgroup>`).join('')}</select></label></section>
      <form id="equipment-form">
        ${needsEquipmentUnlock(getUnit()) ? `<section class="panel equipment-unlock"><label class="checkbox-label"><input type="checkbox" name="unlocked" data-equipment-refresh ${draft.unlocked ? 'checked' : ''}>${s.unlock}</label><p class="muted">${s.unlockHelp}</p></section>` : ''}
        <div class="equipment-grid">${slotPanel('weapon')}${slotPanel('accessory')}</div>
        ${orbEditor.render()}
        <p class="form-error" role="alert">${esc(error)}</p><div class="dialog-actions"><button class="button secondary" type="button" data-action="equipment-discard">${s.cancel}</button><button class="button primary" type="submit">${s.save}</button></div>
      </form><section class="panel equipment-notes"><p>${s.note}</p><p class="muted">${s.rules}</p><p class="muted">${s.partial} ${s.compatibility}</p><a href="${EQUIPMENT_SOURCE}" target="_blank" rel="noopener noreferrer">${s.source} ↗</a></section>`;
  }
  function action(name, button) {
    if (!name.startsWith('equipment-')) return false;
    capture(); error = '';
    const slot = button.dataset.slot;
    if (name === 'equipment-discard') { load(selected); return true; }
    if (!['weapon', 'accessory'].includes(slot)) return false;
    if (name === 'equipment-add-item') {
      if (needsEquipmentUnlock(getUnit()) && !draft.unlocked) throw new Error(equipmentText().unlockFirst);
      draft[slot] = { type: slot === 'weapon' ? 'sword' : null, rarity: 'B', level: null, lines: [] };
    }
    if (name === 'equipment-remove-item') draft[slot] = null;
    if (name === 'equipment-add-line' && draft[slot] && draft[slot].lines.length < (draft[slot].rarity === 'U' ? 3 : LINE_LIMITS[draft[slot].rarity])) draft[slot].lines.push({ statId: '', value: null });
    if (name === 'equipment-remove-line' && draft[slot]) draft[slot].lines.splice(Number(button.dataset.index), 1);
    if (name === 'equipment-remove-unique' && draft[slot]) draft[slot].unique = null;
    if (name === 'equipment-remove-legacy-line' && draft[slot]?.legacyLines) draft[slot].legacyLines.splice(Number(button.dataset.index), 1);
    return true;
  }
  function change(event) {
    if (event.target.id === 'equipment-unit') { select(event.target.value); return true; }
    if (event.target.hasAttribute?.('data-equipment-refresh')) {
      capture();
      // Skill-level affixes have a fixed +1, rather than a guessed skill effect.
      for (const slot of ['weapon', 'accessory']) {
        const item = draft[slot];
        if (item?.rarity === 'U' && !Object.hasOwn(item, 'unique')) item.unique = null;
        item?.lines.forEach(line => {
          const stat = equipmentStat(line.statId);
          if (stat?.fixedValue !== undefined) line.value = stat.fixedValue;
        });
      }
      return true;
    }
    return false;
  }
  function save() {
    capture();
    try {
      validateEquipment({ [selected]: draft }, getCatalog());
      onSave(selected, structuredClone(draft), orbEditor.getDraft()); original = JSON.stringify(draft); orbEditor.markSaved(); error = '';
      return true;
    } catch (err) { error = err.message; return false; }
  }
  return { render, action, change, save, select, capture, hasChanges, discard };
}
