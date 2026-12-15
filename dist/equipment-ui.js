import { getLang } from './i18n.js';
import { createOrbEditor } from './orbs-ui.js';
import { orbById, orbLabel } from './orbs.js';
import { RARITIES, LINE_LIMITS, MAX_IMPORTED_LINES, MAX_EQUIPMENT_LEVEL, EQUIPMENT_SOURCE, UNIQUE_PROPERTIES, equipmentStat, equipmentLabel, equipmentUnit,
  supportsEquipment, needsEquipmentUnlock, emptyEquipment, allowedStats, validateEquipment } from './equipment.js';
import { RUNES, RUNE_DUNGEONS, MAX_RUNE_SOCKETS, runeById, runeLabel, dungeonLabel, runeUnitLabel, isIntegerRune, runeScope, runeFitsSlot, runeInactive,
  missingGrantRune, runeGrantFor, validRuneValue, deckRuneConflicts, RUNE_FREE_RARITIES } from './runes.js';

const STRINGS = {
  en: {
    title: 'Equipment', sub: 'An inventory of what your units wear. It is a record only: targets and the spending plan do not use it yet.', rulesTitle: 'Entry rules and sources', unit: 'Unit',
    weapon: 'Weapon', accessory: 'Accessory', rarity: 'Rarity', level: 'Item level', unknownLevel: 'Not recorded', stat: 'Bonus', value: 'Value',
    addItem: 'Equip item', removeItem: 'Remove item', addLine: '+ Add bonus', removeLine: 'Remove bonus', empty: 'Nothing equipped',
    save: 'Save equipment', cancel: 'Cancel', choose: 'Select bonus…', saved: 'Equipment saved.',
    leave: 'Discard unsaved equipment changes?', unlock: 'I have unlocked item slots for this unit in the game',
    unlockHelp: 'TA and tower unlock requirements are not verified by the cited wiki. Confirm availability in your game; the planner does not infer it from unit level.',
    unlockFirst: 'Confirm that item slots are unlocked before equipping items.',
    source: 'Wiki: Hero Items', note: 'Enter the values displayed on the item. Percentage values use 20 for 20%. Cooldown reductions use a positive magnitude. Bonuses are recorded separately; build power is not calculated yet.',
    rules: 'Wiki limits: B — 1 line; A/S — 2; L — 3; E — 3 base lines + 1 epic. Up to one legendary line for L/E. Repeated normal bonuses are allowed.',
    uNote: 'U: 3 normal bonuses + 1 unique property, using the list supplied by the project owner. These U rules have not been independently verified against the wiki.',
    unique: 'Unique property', chooseUnique: 'Select unique property…', fixedEffect: 'Fixed effect — no numeric value', maximum: 'Maximum',
    removeUnique: 'Remove unique property', legacy: 'Archived lines from the previous U format (not equipped bonuses)',
    uniqueOnlyU: 'Unique properties require U rarity. Remove the property before saving a lower rarity.',
    partial: 'You can save a partially recorded item and finish its bonus lines later.', lines: 'Bonus lines',
    normal: 'Normal', legendary: 'Legendary', epic: 'Epic', chain: 'Applies to units using chain attacks.',
    multishot: 'Archer heroes only; does not apply to every archer ability.',
    dialogTitle: name => `${name}: equipment`, addItems: 'Add items', weaponShort: 'Weapon', accessoryShort: 'Accessory', orbShort: 'Orb',
    lvl: 'lvl', summaryAria: name => `${name}: edit equipment`,
    runes: 'Runes', runesUnknown: 'Runes are not recorded for this item. An unrecorded list does not mean the item has none.', recordRunes: 'Record runes',
    addRune: '+ Add rune', removeRune: 'Remove rune', chooseRune: 'Select rune…', rune: 'Rune', runeShort: 'runes',
    onePerDeck: 'One per deck', onePerUnit: 'One per unit', runeInactive: name => `Placed correctly, but the effect works only on ${name}.`,
    grantInactive: 'This rune does nothing on this unit: it lets the item be worn by another unit type.',
    range: (min, max, unit) => `Range: ${min} to ${max} ${unit}`,
    needGrant: { tower: 'Without a rune, towers wear B–S items only. Add “Can be equipped to towers” for L/E/U.', 'town-archers': 'Without a rune, Town Archers wear B–S items only. Add “Can be equipped to Town Archers” (bow or accessory) for L/E/U.' },
    recordGrant: 'Towers and Town Archers wear L/E/U items only with a special rune. Record this item’s runes to check it.',
    runeIncomplete: n => `Rune ${n}: select a rune and enter a value within its range.`,
    runeSlot: n => `Rune ${n} does not fit this item.`, runeTwice: name => `“${name}” can be used only once on this unit.`,
    deckConflict: (rune, names) => `“${rune}” is one per deck, but the active build already has it on: ${names}.`,
    runesNote: 'Runes: up to 2 per item. List, ranges and limits are supplied by the project owner; “one per deck” is checked against the active build.'
  },
  uk: {
    title: 'Спорядження', sub: 'Інвентар того, що надіто на ваших юнітів. Це лише облік: цілі та план витрат його поки не враховують.', rulesTitle: 'Правила запису та джерела', unit: 'Юніт',
    weapon: 'Зброя', accessory: 'Аксесуар', rarity: 'Рідкість', level: 'Рівень предмета', unknownLevel: 'Не вказано', stat: 'Бонус', value: 'Значення',
    addItem: 'Додати предмет', removeItem: 'Прибрати предмет', addLine: '+ Додати бонус', removeLine: 'Видалити бонус', empty: 'Нічого не споряджено',
    save: 'Зберегти спорядження', cancel: 'Скасувати', choose: 'Оберіть бонус…', saved: 'Спорядження збережено.',
    leave: 'Скасувати незбережені зміни спорядження?', unlock: 'Я відкрив слоти предметів для цього юніта у грі',
    unlockHelp: 'Умови відкриття слотів TA та веж не підтверджені наведеною вікі. Перевірте доступність у грі; планер не визначає її за рівнем юніта.',
    unlockFirst: 'Перед додаванням предметів підтвердьте, що слоти вже відкриті.',
    source: 'Вікі: Hero Items', note: 'Вводьте значення, показані на предметі. Для 20% введіть 20. Скорочення перезарядки вводьте додатним числом. Бонуси зберігаються окремо; загальна сила білду поки не розраховується.',
    rules: 'Ліміти вікі: B — 1 рядок; A/S — 2; L — 3; E — 3 базові рядки + 1 епічний. Для L/E до одного легендарного рядка. Звичайні бонуси можуть повторюватися.',
    uNote: 'U: 3 звичайні бонуси + 1 унікальна властивість за списком власника проєкту. Ці правила U ще не перевірені незалежно за вікі.',
    unique: 'Унікальна властивість', chooseUnique: 'Оберіть унікальну властивість…', fixedEffect: 'Фіксований ефект — без числового значення', maximum: 'Максимум',
    removeUnique: 'Прибрати унікальну властивість', legacy: 'Архівні рядки попереднього формату U (не є активними бонусами)',
    uniqueOnlyU: 'Унікальні властивості доступні лише для U. Перед збереженням нижчої рідкості приберіть властивість.',
    partial: 'Можна зберегти частково записаний предмет і доповнити рядки пізніше.', lines: 'Рядки бонусів',
    normal: 'Звичайні', legendary: 'Легендарні', epic: 'Епічні', chain: 'Для юнітів із ланцюговими атаками.',
    multishot: 'Лише для героїв-лучників; діє не на всі їхні вміння.',
    dialogTitle: name => `${name}: спорядження`, addItems: 'Додати предмети', weaponShort: 'Зброя', accessoryShort: 'Аксесуар', orbShort: 'Орб',
    lvl: 'рів.', summaryAria: name => `${name}: редагувати спорядження`,
    runes: 'Руни', runesUnknown: 'Руни цього предмета не записані. Це не означає, що рун на ньому немає.', recordRunes: 'Записати руни',
    addRune: '+ Додати руну', removeRune: 'Прибрати руну', chooseRune: 'Оберіть руну…', rune: 'Руна', runeShort: 'руни',
    onePerDeck: 'Одна на колоду', onePerUnit: 'Одна на юніта', runeInactive: name => `Руна вставлена коректно, але діє лише на ${name}.`,
    grantInactive: 'На цьому юніті руна нічого не дає: вона дозволяє надіти предмет іншому типу юнітів.',
    range: (min, max, unit) => `Діапазон: від ${min} до ${max} ${unit}`,
    needGrant: { tower: 'Без руни вежі носять лише предмети B–S. Для L/E/U додайте руну «Можна надіти на вежі».', 'town-archers': 'Без руни міські лучники носять лише предмети B–S. Для L/E/U додайте руну «Можна надіти на міських лучників» (лук або аксесуар).' },
    recordGrant: 'Вежі та міські лучники носять L/E/U лише зі спеціальною руною. Запишіть руни предмета, щоб планер це перевірив.',
    runeIncomplete: n => `Руна ${n}: оберіть руну та введіть значення в її діапазоні.`,
    runeSlot: n => `Руна ${n} не підходить до цього предмета.`, runeTwice: name => `«${name}» можна використати лише один раз на цьому юніті.`,
    deckConflict: (rune, names) => `«${rune}» — одна на колоду, а в активному білді вона вже є на: ${names}.`,
    runesNote: 'Руни: до 2 на предмет. Перелік, діапазони й обмеження надав власник проєкту; «одна на колоду» перевіряється для активного білду.'
  }
};
export const equipmentText = () => STRINGS[getLang()];

// A compact, read-only line of what a unit wears, so the account and dashboard
// show the gear without opening the editor. The whole line opens the editor.
export function equipmentSummary(unit, profile, { escape: esc, icon }) {
  if (!supportsEquipment(unit)) return '';
  const s = equipmentText(), gear = profile.equipment?.[unit.id], orbId = profile.orbs?.assignments?.[unit.id];
  const chip = (slot, item) => `<span class="gear-chip"><b class="rarity rarity-${esc(item.rarity)}">${esc(item.rarity)}</b>${s[`${slot}Short`]}${item.level === null || item.level === undefined ? '' : ` · ${s.lvl} ${item.level}`}${item.runes?.length ? ` · ◆${item.runes.length}` : ''}</span>`;
  const chips = [
    ...['weapon', 'accessory'].filter(slot => gear?.[slot]).map(slot => chip(slot, gear[slot])),
    ...(orbId ? [`<span class="gear-chip orb">${s.orbShort}: ${esc(orbLabel(orbById(orbId) ?? { en: orbId, uk: orbId }))}</span>`] : [])
  ];
  return `<button type="button" class="gear-summary${chips.length ? '' : ' gear-empty'}" data-action="open-equipment" data-id="${esc(unit.id)}" aria-label="${esc(s.summaryAria(unit.name))}" title="${esc(s.summaryAria(unit.name))}">${icon('sword')}${chips.length ? chips.join('') : `<span class="gear-add">${s.addItems}</span>`}</button>`;
}

export function createEquipmentEditor({ getCatalog, getProfile, getDeckUnitIds = () => [], onSave, escape: esc }) {
  let selected = '', draft = null, original = '', error = '';
  const orbEditor = createOrbEditor({ getProfile, getCatalog, escape: esc });
  const getUnit = () => getCatalog().units.find(u => u.id === selected);
  function load(id) {
    selected = id;
    draft = structuredClone(getProfile().equipment?.[id] ?? emptyEquipment());
    for (const slot of ['weapon', 'accessory']) if (draft[slot] && draft[slot].level === undefined) draft[slot].level = null;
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
      item.rarity = data.get(`${slot}:rarity`);
      const level = data.get(`${slot}:level`);
      item.level = level === null || !String(level).trim() ? null : Number(level);
      item.lines.forEach((line, i) => {
        line.statId = data.get(`${slot}:stat:${i}`);
        const raw = data.get(`${slot}:value:${i}`);
        line.value = raw === null || !String(raw).trim() ? null : Number(String(raw).trim().replace(',', '.'));
      });
      (item.runes ?? []).forEach((entry, i) => {
        entry.runeId = data.get(`${slot}:rune:${i}`) ?? entry.runeId;
        const r = runeById(entry.runeId), raw = data.get(`${slot}:rune-value:${i}`);
        entry.value = r?.fixedValue ?? (raw === null || !String(raw).trim() ? null : Number(String(raw).trim().replace(',', '.')));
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
  function discard() { draft = null; selected = ''; error = ''; }
  // The editor works on one unit at a time, inside a dialog opened from the account or dashboard.
  function open(id) {
    if (!supportsEquipment(getCatalog().units.find(u => u.id === id))) return false;
    load(id); return true;
  }
  const isOpen = () => draft !== null;
  const title = () => equipmentText().dialogTitle(getUnit()?.name ?? selected);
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
  function runePanel(slot, item) {
    const s = equipmentText(), unit = getUnit(), catalog = getCatalog();
    const grant = runeGrantFor(unit), aboveS = !RUNE_FREE_RARITIES.includes(item.rarity);
    if (!Array.isArray(item.runes)) return `<div class="equipment-runes"><h3>${s.runes}</h3><p class="muted">${s.runesUnknown}</p>
      ${grant && aboveS ? `<p class="notice amber-note">${s.recordGrant}</p>` : ''}
      <button type="button" class="button secondary" data-action="equipment-record-runes" data-slot="${slot}">${s.recordRunes}</button></div>`;
    const fitting = RUNES.filter(r => runeFitsSlot(r, slot, selected));
    const label = r => `${runeLabel(r)}${r.unit === 'effect' ? '' : r.fixedValue !== undefined ? ` +${r.fixedValue}` : ` (${r.min}…${r.max} ${runeUnitLabel(r)})`}${runeScope(r, catalog) ? ` — ${runeScope(r, catalog)}` : ''}`;
    const rows = item.runes.map((entry, i) => {
      const r = runeById(entry.runeId);
      const notes = r ? [r.limit === 'deck' ? s.onePerDeck : r.limit === 'unit' ? s.onePerUnit : '', runeScope(r, catalog)].filter(Boolean).join(' · ') : '';
      const inactive = r && runeInactive(r, unit) ? (r.target ? s.runeInactive(catalog.units.find(u => u.id === r.target)?.name ?? r.target) : s.grantInactive) : '';
      return `<div class="equipment-line"><label>${s.rune} ${i + 1}<select name="${slot}:rune:${i}" data-equipment-refresh required>${option('', s.chooseRune, entry.runeId)}
          ${r && !fitting.includes(r) ? option(r.id, label(r), entry.runeId) : ''}
          ${Object.keys(RUNE_DUNGEONS).map(d => `<optgroup label="${esc(dungeonLabel(d))}">${fitting.filter(f => f.dungeon === d).map(f => option(f.id, label(f), entry.runeId)).join('')}</optgroup>`).join('')}</select></label>
        ${!r ? '<span></span>' : r.unit === 'effect' ? `<p class="muted">${s.fixedEffect}</p>` : `<label>${s.value} (${runeUnitLabel(r)})<input name="${slot}:rune-value:${i}" type="number" min="${r.min}" max="${r.max}" step="${isIntegerRune(r) ? 1 : 'any'}" value="${entry.value ?? ''}" ${r.fixedValue !== undefined ? 'readonly' : ''} required></label>`}
        <button class="icon-button" type="button" data-action="equipment-remove-rune" data-slot="${slot}" data-index="${i}" aria-label="${s.removeRune} ${i + 1}">×</button>
        ${notes || r && r.unit !== 'effect' && r.fixedValue === undefined ? `<small class="muted equipment-line-help">${esc([notes, r && r.unit !== 'effect' && r.fixedValue === undefined ? s.range(r.min, r.max, runeUnitLabel(r)) : ''].filter(Boolean).join(' · '))}</small>` : ''}
        ${inactive ? `<small class="equipment-line-help amber-text">${esc(inactive)}</small>` : ''}
      </div>`;
    }).join('');
    return `<div class="equipment-runes"><h3>${s.runes} <span class="muted">${item.runes.length} / ${MAX_RUNE_SOCKETS}</span></h3>
      ${missingGrantRune(item, unit) ? `<p class="notice amber-note">${s.needGrant[grant]}</p>` : ''}
      <div class="equipment-lines">${rows}</div>
      <button type="button" class="button secondary" data-action="equipment-add-rune" data-slot="${slot}" ${item.runes.length >= MAX_RUNE_SOCKETS ? 'disabled' : ''}>${s.addRune}</button></div>`;
  }
  function slotPanel(slot) {
    const s = equipmentText(), item = draft[slot], unit = getUnit();
    const locked = needsEquipmentUnlock(unit) && !draft.unlocked;
    if (!item) return `<section class="panel equipment-slot"><h2>${s[slot]}</h2><p class="muted">${s.empty}</p><button class="button secondary" type="button" data-action="equipment-add-item" data-slot="${slot}" ${locked ? 'disabled' : ''}>${s.addItem}</button></section>`;
    const stats = allowedStats(item.rarity, unit);
    const limit = item.rarity === 'U' ? 3 : LINE_LIMITS[item.rarity];
    return `<section class="panel equipment-slot"><div class="section-heading"><h2>${s[slot]}</h2><button class="text-button" type="button" data-action="equipment-remove-item" data-slot="${slot}">${s.removeItem}</button></div>
      <div class="form-grid">
      <label>${s.rarity}<select name="${slot}:rarity" data-equipment-refresh>${RARITIES.map(r => option(r, r, item.rarity)).join('')}</select></label>
      <label>${s.level} (0–${MAX_EQUIPMENT_LEVEL})<input name="${slot}:level" type="number" min="0" max="${MAX_EQUIPMENT_LEVEL}" step="1" value="${item.level ?? ''}" placeholder="${s.unknownLevel}"></label></div>
      ${item.rarity === 'U' ? `<p class="notice amber-note">${s.uNote}</p>` : ''}
      <details class="equipment-details" ${item.lines.length ? 'open' : ''}><summary>${s.lines} <span class="muted">${item.lines.length}${limit === null ? '' : ` / ${limit}`}</span></summary>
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
      <button type="button" class="button secondary" data-action="equipment-add-line" data-slot="${slot}" ${item.lines.length >= (limit ?? MAX_IMPORTED_LINES) ? 'disabled' : ''}>${s.addLine}</button></details>
      ${uniquePanel(slot, item)}
      ${runePanel(slot, item)}
      ${item.legacyLines?.length ? `<details><summary>${s.legacy}</summary>${item.legacyLines.map((line, i) => `<p>${esc(equipmentLabel(equipmentStat(line.statId)))}: ${line.value} ${equipmentUnit(equipmentStat(line.statId))} <button type="button" class="text-button" data-action="equipment-remove-legacy-line" data-slot="${slot}" data-index="${i}">${s.removeLine}</button></p>`).join('')}</details>` : ''}
    </section>`;
  }
  function render() {
    const s = equipmentText();
    if (!draft) return '';
    return `<p class="muted equipment-sub">${s.sub}</p>
      <form id="equipment-form" class="equipment-form">
        ${needsEquipmentUnlock(getUnit()) ? `<section class="panel equipment-unlock"><label class="checkbox-label"><input type="checkbox" name="unlocked" data-equipment-refresh ${draft.unlocked ? 'checked' : ''}>${s.unlock}</label><p class="muted">${s.unlockHelp}</p></section>` : ''}
        <div class="equipment-grid">${slotPanel('weapon')}${slotPanel('accessory')}</div>
        ${orbEditor.render()}
        <details class="hint"><summary><span>ⓘ ${s.rulesTitle}</span></summary><div class="hint-body equipment-notes"><p>${s.note}</p><p class="muted">${s.rules}</p><p class="muted">${s.runesNote}</p><p class="muted">${s.partial}</p><a href="${EQUIPMENT_SOURCE}" target="_blank" rel="noopener noreferrer">${s.source} ↗</a></div></details>
        <p class="form-error" role="alert">${esc(error)}</p><div class="dialog-actions"><button class="button secondary" type="button" data-action="equipment-discard">${s.cancel}</button><button class="button primary" type="submit">${s.save}</button></div>
      </form>`;
  }
  function action(name, button) {
    if (!name.startsWith('equipment-')) return false;
    capture(); error = '';
    const slot = button.dataset.slot;
    if (!['weapon', 'accessory'].includes(slot)) return false;
    if (name === 'equipment-add-item') {
      if (needsEquipmentUnlock(getUnit()) && !draft.unlocked) throw new Error(equipmentText().unlockFirst);
      draft[slot] = { rarity: 'B', level: null, lines: [], runes: [] };
    }
    if (name === 'equipment-remove-item') draft[slot] = null;
    if (name === 'equipment-add-line' && draft[slot] && draft[slot].lines.length < (draft[slot].rarity === 'U' ? 3 : LINE_LIMITS[draft[slot].rarity])) draft[slot].lines.push({ statId: '', value: null });
    if (name === 'equipment-remove-line' && draft[slot]) draft[slot].lines.splice(Number(button.dataset.index), 1);
    if (name === 'equipment-remove-unique' && draft[slot]) draft[slot].unique = null;
    if (name === 'equipment-record-runes' && draft[slot] && !Array.isArray(draft[slot].runes)) draft[slot].runes = [];
    if (name === 'equipment-add-rune' && Array.isArray(draft[slot]?.runes) && draft[slot].runes.length < MAX_RUNE_SOCKETS) draft[slot].runes.push({ runeId: '', value: null });
    if (name === 'equipment-remove-rune' && Array.isArray(draft[slot]?.runes)) draft[slot].runes.splice(Number(button.dataset.index), 1);
    if (name === 'equipment-remove-legacy-line' && draft[slot]?.legacyLines) draft[slot].legacyLines.splice(Number(button.dataset.index), 1);
    return true;
  }
  function change(event) {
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
        item?.runes?.forEach(entry => {
          const r = runeById(entry.runeId);
          if (r?.fixedValue !== undefined) entry.value = r.fixedValue;
        });
      }
      return true;
    }
    return false;
  }
  // Specific messages before the generic validator, so the owner sees which rune to fix.
  function checkRunes() {
    const s = equipmentText(), unit = getUnit(), used = new Set();
    let n = 0;
    for (const slot of ['weapon', 'accessory']) {
      const item = draft[slot];
      if (!item) continue;
      if (missingGrantRune(item, unit)) throw new Error(s.needGrant[runeGrantFor(unit)]);
      for (const entry of item.runes ?? []) {
        n++;
        const r = runeById(entry.runeId);
        if (!r || !validRuneValue(r, entry.value)) throw new Error(s.runeIncomplete(n));
        if (!runeFitsSlot(r, slot, selected)) throw new Error(s.runeSlot(n));
        if (r.limit && used.has(r.id)) throw new Error(s.runeTwice(runeLabel(r)));
        used.add(r.id);
      }
    }
    const deck = getDeckUnitIds();
    if (!deck.includes(selected)) return;
    const equipment = { ...getProfile().equipment, [selected]: draft };
    const conflict = deckRuneConflicts(equipment, deck).find(c => c.unitIds.includes(selected));
    if (conflict) throw new Error(s.deckConflict(runeLabel(runeById(conflict.runeId)),
      conflict.unitIds.filter(id => id !== selected).map(id => getCatalog().units.find(u => u.id === id)?.name ?? id).join(', ')));
  }
  function save() {
    capture();
    try {
      checkRunes();
      validateEquipment({ [selected]: draft }, getCatalog());
      onSave(selected, structuredClone(draft), orbEditor.getDraft()); original = JSON.stringify(draft); orbEditor.markSaved(); error = '';
      return true;
    } catch (err) { error = err.message; return false; }
  }
  return { render, action, change, save, open, isOpen, title, capture, hasChanges, discard };
}
