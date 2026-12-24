import { ui } from './i18n.js';

// Multi-select unit grid shared by the account page, the build editor and onboarding.
// Selection lives in memory; toggling a tile patches the DOM instead of re-rendering the dialog.
export function createPicker({ getCatalog, escape: esc, icon, toast }) {
  let config = null, picked = new Set(), category = 'all', search = '';
  const categoriesIn = units => getCatalog().categories.filter(c => units.some(u => u.kind === c.id));
  const usedIn = kind => (config.limits?.[kind]?.used ?? 0) + config.units.filter(u => u.kind === kind && picked.has(u.id)).length;
  const limitOf = kind => config.limits?.[kind]?.limit ?? null;
  const chipCount = kind => {
    if (kind === 'all') return picked.size ? String(picked.size) : '';
    const limit = limitOf(kind), count = usedIn(kind);
    return limit === null ? (count ? String(count) : '') : `${count}/${limit}`;
  };
  const byName = unit => unit.name.toLowerCase().includes(search);
  const matchedPromotions = unit => search ? unit.promotions.filter(p => p.name.toLowerCase().includes(search)).map(p => p.name) : [];
  const matches = unit => (category === 'all' || unit.kind === category) && (byName(unit) || matchedPromotions(unit).length > 0);
  // Explains a hit that the unit name alone does not: "Archer" for "dark lightning".
  const promotionNote = unit => byName(unit) ? '' : matchedPromotions(unit).join(', ');
  const confirmLabel = () => `${config.confirmLabel}${picked.size ? ` (${picked.size})` : ''}`;

  function body() {
    const s = ui(), cats = categoriesIn(config.units);
    if (category !== 'all' && !cats.some(c => c.id === category)) category = 'all';
    const groups = (category === 'all' ? cats : cats.filter(c => c.id === category)).map(c => ({ c, list: config.units.filter(u => u.kind === c.id) }));
    return `<div class="picker">${config.header ?? ''}${config.hint ? `<p class="muted">${config.hint}</p>` : ''}
      <div class="picker-tools"><input id="picker-search" type="search" value="${esc(search)}" placeholder="${esc(s.pickerSearch)}" aria-label="${esc(s.pickerSearch)}"></div>
      <div class="filter-tabs picker-tabs" aria-label="${esc(s.pickerCategories)}">${[{ id: 'all', name: s.filterAll }, ...cats].map(c => `<button type="button" data-pick-category="${esc(c.id)}" class="${category === c.id ? 'selected' : ''}" aria-pressed="${category === c.id}">${esc(c.name)} <span data-pick-count="${esc(c.id)}">${chipCount(c.id)}</span></button>`).join('')}</div>
      <div class="picker-scroll">${groups.map(({ c, list }) => `<div class="picker-group" data-pick-group="${esc(c.id)}" ${list.some(matches) ? '' : 'hidden'}>${category === 'all' ? `<h3>${esc(c.name)}</h3>` : ''}
        <div class="picker-grid">${list.map(u => `<button type="button" class="pick-tile" data-pick="${esc(u.id)}" aria-pressed="${picked.has(u.id)}" ${matches(u) ? '' : 'hidden'}><span class="avatar ${esc(u.color)}">${icon(u.icon)}</span><span class="pick-name">${esc(u.name)}<small data-pick-note ${promotionNote(u) ? '' : 'hidden'}>${esc(promotionNote(u))}</small></span><span class="pick-check">${icon('check')}</span></button>`).join('')}</div></div>`).join('')}
        ${config.units.length ? '' : `<div class="empty small">${s.pickerEmpty}</div>`}</div>
      <p class="form-error" role="alert"></p>
      <div class="dialog-actions"><button type="button" class="button secondary" data-action="${config.secondary?.action ?? 'close-modal'}">${config.secondary?.label ?? s.btnCancel}</button><button type="button" class="button primary" data-action="picker-confirm" id="picker-confirm">${icon('check')} <span>${confirmLabel()}</span></button></div></div>`;
  }
  // DOM helpers are optional so the template smoke tests can drive the same handlers.
  function syncDom(tile, id) {
    tile?.setAttribute?.('aria-pressed', String(picked.has(id)));
    for (const el of document.querySelectorAll('[data-pick-count]')) el.textContent = chipCount(el.dataset.pickCount);
    const label = document.querySelector('#picker-confirm span');
    if (label) label.textContent = confirmLabel();
  }
  return {
    isOpen: () => config !== null,
    /** units: catalog units offered; limits: { kind: { used, limit } } for slot-limited builds. */
    open(options) {
      config = { hint: '', limits: null, initial: [], ...options };
      picked = new Set(config.initial); category = 'all'; search = '';
      return body();
    },
    body,
    close() { config = null; picked = new Set(); },
    selected: () => config ? config.units.filter(u => picked.has(u.id)).map(u => u.id) : [],
    config: () => config,
    toggle(id, tile) {
      if (!config) return;
      const unit = config.units.find(u => u.id === id);
      if (!unit) return;
      if (picked.has(id)) picked.delete(id);
      else {
        const limit = limitOf(unit.kind);
        if (limit !== null && usedIn(unit.kind) >= limit) { toast(ui().pickerSlotFull(getCatalog().categories.find(c => c.id === unit.kind)?.name ?? unit.kind, limit)); return; }
        picked.add(id);
      }
      syncDom(tile, id);
    },
    /** Returns true when the dialog body must be re-rendered. */
    setCategory(id) { if (!config || category === id) return false; category = id; return true; },
    setSearch(value) {
      if (!config) return;
      search = String(value ?? '').trim().toLowerCase();
      for (const tile of document.querySelectorAll('[data-pick]')) {
        const unit = config.units.find(u => u.id === tile.dataset.pick);
        tile.hidden = !unit || !matches(unit);
        const note = tile.querySelector('[data-pick-note]');
        if (unit && note) { note.textContent = promotionNote(unit); note.hidden = !note.textContent; }
      }
      for (const group of document.querySelectorAll('[data-pick-group]')) group.hidden = !config.units.some(u => u.kind === group.dataset.pickGroup && matches(u));
    }
  };
}
