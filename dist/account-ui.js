import { ui } from './i18n.js';
import { unitById, supportsLevel, supportsPromotion, minLevel, levelLimit } from './catalog.js';
import { CORE_UNIT_IDS, ownedUnitIds } from './core.js';
import { supportsEquipment } from './equipment.js';

// The account is what the player has; a build is what they aim for. Every
// trackable unit can be recorded here whether or not the active build uses it.
export const isTrackable = unit => !!unit && supportsLevel(unit) && !CORE_UNIT_IDS.includes(unit.id);
// Small caps are nudged one level at a time; open-ended levels move in bulk.
export const levelSteps = unit => unit?.maxLevel !== null && unit?.maxLevel !== undefined && unit.maxLevel <= 120 ? [-1, 1] : [10, 100, 1000];

export function createAccountPage({ getCatalog, getProfile, getRows, getDelta, escape: esc, icon, fmt, fmtLevel, avatar, heading, options }) {
  const isMaxed = (unit, level) => unit.maxLevel !== null && unit.maxLevel !== undefined && level !== null && level !== undefined && level >= unit.maxLevel;

  function rowMeta(unit, row, level) {
    const s = ui(), parts = [];
    if (isMaxed(unit, level)) parts.push(`<span class="ready">${s.accountMaxed}</span>`);
    else if (unit.maxLevel !== null && unit.maxLevel !== undefined) parts.push(s.accountCap(fmtLevel(unit.maxLevel, unit)));
    if (!row) parts.push(s.accountNotInBuild);
    else if (row.promotionMismatch) parts.push(`<span class="close">${esc(s.accountBuildPromotion(row.promotion))}</span>`);
    else if (row.mode === 'none' || row.mode === 'optional') parts.push(s.accountInBuildNoTarget);
    else if (row.deficit === null) parts.push(s.accountTargetUnknown);
    else if (row.deficit > 0) parts.push(`<span class="${row.status}">${esc(s.accountTargetGap(fmtLevel(row.target, unit), fmt(row.deficit)))}</span>`);
    else parts.push(`<span class="ready">${esc(s.accountTargetDone(fmtLevel(row.target, unit)))}</span>`);
    return parts.join(' <span class="sep">·</span> ');
  }
  function unitRow(unit, row, profile) {
    const s = ui(), level = profile.levels[unit.id] ?? null;
    const promotion = supportsPromotion(unit) ? `<select data-account="promotion" data-id="${esc(unit.id)}" aria-label="${esc(s.accountPromotionAria(unit.name))}">${options(unit.promotions, profile.promotions[unit.id], s.accountNoPromotion)}</select>` : '';
    return `<div class="account-row" data-row="${esc(unit.id)}">
      <div class="account-unit">${avatar(unit)}<div class="account-name"><strong>${esc(unit.name)}</strong><small data-live="row:${esc(unit.id)}">${rowMeta(unit, row, level)}</small></div></div>
      <div class="account-level"><input type="number" inputmode="numeric" data-account="level" data-id="${esc(unit.id)}" value="${level ?? ''}" min="${minLevel(unit)}" max="${levelLimit(unit)}" step="1" placeholder="${esc(s.accountLevelPlaceholder)}" aria-label="${esc(s.editUnitLevelAria(unit.name))}">
        <div class="steppers">${levelSteps(unit).map(step => `<button type="button" data-action="account-step" data-id="${esc(unit.id)}" data-step="${step}" aria-label="${esc(s.accountStepAria(unit.name, step))}">${step > 0 ? '+' : '−'}${fmt(Math.abs(step))}</button>`).join('')}</div></div>
      <div class="account-promotion">${promotion}</div>
      <div class="account-actions">${supportsEquipment(unit) ? `<button type="button" class="icon-button" data-action="open-equipment" data-id="${esc(unit.id)}" aria-label="${esc(s.accountEquipmentAria(unit.name))}" title="${esc(s.accountEquipmentAria(unit.name))}">${icon('sword')}</button>` : ''}<button type="button" class="icon-button" data-action="account-remove" data-id="${esc(unit.id)}" aria-label="${esc(s.accountRemoveAria(unit.name))}" title="${esc(s.accountRemoveAria(unit.name))}">${icon('trash')}</button></div>
    </div>`;
  }
  function deltaStrip() {
    const s = ui(), delta = getDelta?.();
    if (!delta || !delta.items.length) return '';
    return `<div class="account-delta">${icon('up')}<div><strong>${esc(s.accountDeltaTitle(delta.since))}</strong><span>${delta.items.map(item => `<b class="${item.reached ? 'ready' : ''}">${esc(item.name)} ${item.delta > 0 ? '+' : '−'}${fmt(Math.abs(item.delta))}${item.reached ? ' ✓' : ''}</b>`).join(' <span class="sep">·</span> ')}</span></div></div>`;
  }
  function render() {
    const s = ui(), catalog = getCatalog(), profile = getProfile();
    const rows = new Map(getRows().map(r => [r.unitId, r]));
    const owned = ownedUnitIds(profile, catalog).map(id => unitById(catalog, id)).filter(isTrackable);
    const missing = [...rows.keys()].map(id => unitById(catalog, id)).filter(u => isTrackable(u) && !owned.includes(u));
    const order = unit => rows.get(unit.id)?.priority ?? 1000;
    const groups = catalog.categories.map(category => ({ category, list: owned.filter(u => u.kind === category.id).sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name)) })).filter(g => g.list.length);
    const core = id => { const unit = unitById(catalog, id); return `<label>${esc(unit?.name ?? id)}<input type="number" inputmode="numeric" data-account="level" data-id="${id}" value="${profile.levels[id] ?? ''}" min="0" max="${levelLimit(unit)}" step="1" placeholder="${esc(s.accountLevelPlaceholder)}"><small data-live="row:${id}">${unit ? rowMeta(unit, rows.get(id), profile.levels[id] ?? null) : ''}</small></label>`; };
    return heading(s.accountEyebrow, s.accountTitle, s.accountSub, `<button class="button primary" data-action="account-add">${icon('plus')} ${s.btnAddUnits}</button>`) +
      `<form id="account-form" novalidate autocomplete="off">
        <section class="panel account-core">
          <label>${s.fieldProfileName}<input data-account="name" value="${esc(profile.name)}" maxlength="100" required></label>
          <label>${s.fieldCurrentWave}<input type="number" inputmode="numeric" data-account="wave" value="${profile.wave ?? ''}" min="1" max="1000000000" step="1" placeholder="${esc(s.accountLevelPlaceholder)}"><small>${s.accountWaveHint}</small></label>
          ${core('castle')}${core('town-archers')}
        </section>
        <div data-live="account-delta">${deltaStrip()}</div>
        <div data-live="account-missing">${missing.length ? `<div class="notice account-missing">${icon('info')}<span>${esc(s.accountMissing(missing.map(u => u.name).join(', ')))}</span><button type="button" class="button secondary" data-action="account-add-build">${icon('plus')} ${s.btnAddFromBuild}</button></div>` : ''}</div>
        ${groups.map(({ category, list }) => `<section class="account-group"><div class="section-heading"><h2>${esc(category.name)} <span class="count">${list.length}</span></h2></div><div class="account-rows">${list.map(u => unitRow(u, rows.get(u.id), profile)).join('')}</div></section>`).join('')}
        ${groups.length ? '' : `<div class="empty panel"><div class="empty-symbol">${icon('user')}</div><h2>${s.accountEmptyTitle}</h2><p>${s.accountEmptySub}</p><button type="button" class="button primary" data-action="account-add">${icon('plus')} ${s.btnAddUnits}</button></div>`}
      </form>`;
  }
  return { render };
}
