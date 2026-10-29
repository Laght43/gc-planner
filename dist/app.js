import { clone, migrateGlobalDh, initialState, demoProfile, newProfile, validateState, validatePreset, validateProfile, numberValue,
  analyze as coreAnalyze, sortUpgrades, compareSnapshots, entriesFor, CORE_UNIT_IDS, ensureCoreEntries } from './core.js';

import { validateCatalog, unitById, promotionById, supportsPromotion, supportsRole, supportsLevel, slotUsage, validateDeck, minLevel, levelLimit, migrateV1 } from './catalog.js';
import { createAdmin } from './admin.js';
import { getLang, setLang, getLocale, ui, LANG_STORAGE_KEY, SUPPORTED_LANGS, localizeCatalogData, localizeSource, STRINGS } from './i18n.js';
import { supportsEquipment, migrateEquipmentState } from './equipment.js';
import { applyOrbDraft } from './orbs.js';
import { createEquipmentEditor, equipmentText } from './equipment-ui.js';

const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => n === null || n === undefined ? '—' : new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 0 }).format(n);
const isTreasureUnit = u => ['treasure', 'treasure-weapon'].includes(u?.kind);
const isFixedCapOnlyUnit = u => isTreasureUnit(u) || u?.kind === 'altar';
const isMaxedUnit = (u, lvl) => u?.maxLevel !== null && u?.maxLevel !== undefined && lvl !== null && lvl !== undefined && lvl >= u.maxLevel;
const isOverviewUnit = u => !!u && !isCoreUnit(u.id) && !['building', 'treasure', 'treasure-weapon'].includes(u.kind);
const fmtLevel = (n, u) => !supportsLevel(u) ? ui().noLevel : n === null || n === undefined ? '—' : (isTreasureUnit(u) && n > 0 && u?.maxLevel > 1 ? `+${fmt(n)}` : fmt(n));
const levelCapLabel = u => !supportsLevel(u) ? ui().noUpgradesCap : u?.id === 'devil-horn' ? ' (+1…+5)' : u?.maxLevel === null || u?.maxLevel === undefined ? '' : ` (max ${isTreasureUnit(u) ? `+${fmt(u.maxLevel)}` : fmt(u.maxLevel)})`;
const rowOrderGroup = (r, u) => !supportsLevel(u) ? 4 : isMaxedUnit(u, r?.current) ? 3 : (!r || ['none', 'optional'].includes(r.mode)) ? 2 : ['ready', 'over'].includes(r.status) ? 1 : 0;
const ratio = n => n === null || n === undefined ? '—' : new Intl.NumberFormat('en-US', { maximumFractionDigits: 5 }).format(n);
const date = value => new Date(value).toLocaleString(getLocale(), { dateStyle: 'medium', timeStyle: 'short' });
const signed = n => n === null ? '—' : `${n > 0 ? '+' : ''}${fmt(n)}`;
const isCoreUnit = id => CORE_UNIT_IDS.includes(id);
const analyze = (preset, p) => coreAnalyze(preset, p, null, catalog);
const options = (items, selected, empty = null) => (empty === null ? '' : `<option value="">${escape(empty)}</option>`) + items.filter(x => x.enabled !== false || x.id === selected).map(x => `<option value="${escape(x.id)}" ${x.id === selected ? 'selected' : ''}>${escape(x.name)}${x.enabled === false ? ui().disabledSuffix : ''}</option>`).join('');
const promotionControl = (id,value,attrs,label) => { const u=unitById(catalog,id); return supportsPromotion(u) ? `<label>${label}<select ${attrs}>${options(u.promotions,value,ui().notSelected)}</select></label>` : ''; };
const roleControl = (id,value,attrs,label) => { const u=unitById(catalog,id); return supportsRole(u) ? `<label>${label}<select ${attrs}>${options(catalog.roles,value)}</select></label>` : ''; };
const slotSummary = entries => `<div class="slot-summary">${slotUsage(entries,catalog).filter(c=>!['army','castle'].includes(c.id) && (c.used || c.slotLimit!==null)).map(c=>`<span class="mini-tag">${escape(c.name)}: ${c.used}${c.slotLimit===null?'':` / ${c.slotLimit}`}</span>`).join('')}</div>`;
const icons = {
  castle: '<path d="M4 21V7h4v4h3V4h3v7h3V7h4v14H4Zm6 0v-6h5v6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  sliders: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  book: '<path d="M12 5v16M12 5C9 3 5 3 3 4v15c3-1 6-1 9 2 3-3 6-3 9-2V4c-2-1-6-1-9 1Z"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  up: '<path d="m6 14 6-6 6 6M12 8v12"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="m15 4 5 5M4 20l5-1L21 7l-5-5L4 14v6Z"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5"/>',
  bolt: '<path d="m14 2-10 12h7l-1 8L21 9h-8l1-7Z"/>',
  hammer: '<path d="m13 4 7 7-5 5-7-7 5-5ZM11 12 3 20M11 3l10 10"/>',
  bow: '<path d="M4 3c14 0 17 3 17 17L4 3Zm0 0v17h17M4 20 20 4m-5 0h5v5"/>',
  sword: '<path d="m14 3 7 0 0 7L10 18l-4-4L14 3ZM3 15l6 6M6 18l-3 3"/>',
  shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="M12 7v9"/>',
  spark: '<path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
  heart: '<path d="M12 21 3 12C-2 5 8 0 12 7c4-7 14-2 9 5l-9 9Z"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
  list: '<path d="M8 5h13M8 12h13M8 19h13M3 5h.01M3 12h.01M3 19h.01"/>',
  save: '<path d="M4 3h13l4 4v14H3V3h1ZM7 3v6h9V3M7 21v-8h10v8"/>'
};
const icon = (name, extra = '') => `<svg class="icon ${extra}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] ?? icons.target}</svg>`;
const KEY = 'gc-planner:v1';
let builtins, units, sources, state, catalog, defaultCatalog, admin, demo = false, page = 'dashboard', view = 'cards', filter = 'all', sort = 'relative';
let storageError = '', corrupt = null, draft = null, draftKey = 'general', editorCategory = 'all', dragIndex = null, compareA = '', compareB = '', toastTimer;
const equipmentEditor = createEquipmentEditor({
  getCatalog: () => catalog,
  getProfile: () => state.profile,
  getActiveIds: () => entriesFor(active()).entries.map(e => e.unitId),
  escape,
  onSave: (id, loadout, orbDraft) => {
    const next = clone(state.profile);
    next.equipment = { ...next.equipment, [id]: loadout };
    applyOrbDraft(next, id, orbDraft);
    validateProfile(next, catalog);
    state.profile = next;
  }
});
const presets = () => [...builtins, ...state.customPresets];
const emptyPreset = () => ({ id: 'empty-preset', name: ui().defaultPresetName, version: '1.0.0', description: '', status: 'custom', updated: new Date().toISOString().slice(0, 10), sourceIds: [], changelog: [], variants: { general: ensureCoreEntries([], catalog) } });
const active = () => {
  const list = presets();
  const p = list.find(p => p.id === state.activePreset) ?? list[0] ?? emptyPreset();
  return { ...p, variants: { ...p.variants, general: ensureCoreEntries(p.variants.general ?? Object.values(p.variants)[0] ?? [], catalog) } };
};
const profile = () => demo ? demoProfile() : state.profile;
const avatar = row => {
  const u = units.find(u => u.id === row.unitId) ?? { icon: 'target', color: 'teal' };
  return `<span class="avatar ${u.color}">${icon(u.icon)}</span>`;
};
function syncDocumentMeta() {
  const s = ui(), lang = getLang();
  if (document.documentElement) document.documentElement.lang = lang;
  if (typeof document.title === 'string') document.title = s.metaTitle;
  const skip = $('.skip');
  if (skip) skip.textContent = s.skipToContent;
}
function switchLanguage(nextLang) {
  if (!SUPPORTED_LANGS.includes(nextLang) || nextLang === getLang()) return;
  if (draft) captureDraft();
  if (page === 'equipment') equipmentEditor.capture();
  setLang(nextLang);
  try { localStorage.setItem(LANG_STORAGE_KEY, nextLang); } catch {}
  localizeCatalogData(defaultCatalog, nextLang);
  localizeCatalogData(catalog, nextLang);
  if (state?.catalog) localizeCatalogData(state.catalog, nextLang);
  if (state?.profile && [STRINGS.en.defaultProfileName, STRINGS.uk.defaultProfileName].includes(state.profile.name)) {
    state.profile.name = ui(nextLang).defaultProfileName;
  }
  admin?.syncLang?.();
  syncDocumentMeta();
  render();
}
function toast(message) {
  $('#toast').textContent = message; $('#toast').classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 4500);
}
function persist() {
  const s = ui();
  if (corrupt !== null) { storageError = s.toastCorruptBlock; return false; }
  state.updatedAt = new Date().toISOString();
  try {
    validateState(state, builtins);
    localStorage.setItem(KEY, JSON.stringify(state));
    storageError = ''; return true;
  } catch (err) {
    storageError = s.toastSaveFailed(err.message);
    toast(storageError); return false;
  }
}
function shell() {
  const s = ui(), lang = getLang();
  const nav = [['dashboard', 'grid', s.navDashboard], ['presets', 'sliders', s.navPresets], ['equipment', 'sword', equipmentText().title], ['history', 'clock', s.navHistory], ['sources', 'book', s.navSources], ['admin', 'sliders', s.navAdmin]];
  const breadcrumbs = { dashboard: s.breadcrumbDashboard, presets: s.breadcrumbPresets, history: s.breadcrumbHistory, sources: s.breadcrumbSources, data: s.breadcrumbData, admin: s.breadcrumbAdmin };
  $('#app').innerHTML = `
    <aside class="sidebar">
      <a class="brand" href="#dashboard">${icon('castle')}<span>GC <b>PLANNER</b><small>GROW. TRACK. PROGRESS.</small></span></a>
      <div class="nav-label">${s.navSpace}</div>
      <nav aria-label="${escape(s.navAria)}">${nav.map(([id, i, name]) => `<a href="#${id}" class="nav-item ${page === id ? 'active' : ''}" ${page === id ? 'aria-current="page"' : ''}>${icon(i)}<span>${name}</span>${id === 'history' && state.snapshots.length ? `<small>${state.snapshots.length}</small>` : ''}</a>`).join('')}</nav>
      <div class="sidebar-bottom"><div class="local-note">${icon('shield')}<strong>${s.localNoteTitle}</strong><p>${s.localNoteSub}</p></div>
      <a href="#data" class="nav-item ${page === 'data' ? 'active' : ''}">${icon('download')}<span>${s.navData}</span></a>
      <div class="sidebar-footer"><span class="dot"></span> ${s.fanProject} <span>v0.2</span></div></div>
    </aside>
    <div class="workspace">
      <header class="topbar"><span class="breadcrumb">${s.breadcrumbSpace} <span>/</span> <b>${page === 'equipment' ? equipmentText().title : breadcrumbs[page]}</b></span>
        <div class="topbar-right">
          <div class="lang-switch" role="group" aria-label="${escape(s.langLabel)}">
            <button type="button" data-lang="en" class="${lang === 'en' ? 'selected' : ''}" aria-pressed="${lang === 'en'}">EN</button>
            <button type="button" data-lang="uk" class="${lang === 'uk' ? 'selected' : ''}" aria-pressed="${lang === 'uk'}">UA</button>
          </div>
          <span class="save-status ${storageError ? 'warn' : ''}">${icon(storageError ? 'info' : 'check')}${demo ? s.statusDemo : storageError ? s.statusUnsaved : s.statusSaved}</span>
          <button class="profile-chip" data-action="profile"><span>${escape(profile().name.slice(0, 1) || 'G')}</span><b>${escape(profile().name)}</b></button>
        </div>
      </header>
      <main id="main" tabindex="-1">
        ${storageError ? `<div class="notice danger">${icon('info')}<span>${escape(storageError)} <a href="#data">${s.goToData}</a></span></div>` : ''}
        ${demo && page !== 'admin' ? `<div class="demo-banner"><span>${icon('info')} ${s.demoBannerText}</span><button data-action="start">${s.demoBannerAction} ${icon('arrow')}</button></div>` : ''}
        <div id="page-content"></div>
      </main>
      <footer class="main-footer"><span>GC Planner <span>·</span> ${s.footerTagline}</span><a href="#sources">${s.footerSourcesLink} ${icon('arrow')}</a></footer>
    </div>`;
}
function render() {
  syncDocumentMeta();
  shell();
  $('#page-content').innerHTML = page === 'dashboard' ? dashboard() : page === 'presets' ? presetPage() : page === 'equipment' ? equipmentEditor.render() : page === 'history' ? historyPage() : page === 'sources' ? sourcesPage() : page === 'admin' ? admin.render() : dataPage();
}
const heading = (eyebrow, title, sub, actions = '') => `<div class="page-heading"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${sub}</p></div><div class="heading-actions">${actions}</div></div>`;
const sourceLinks = p => p.sourceIds.map(id => {
  const s = sources.find(s => s.id === id);
  return s ? `<a href="${escape(s.url)}" target="_blank" rel="noopener noreferrer">${escape(s.title)} ↗</a>` : `<span>${escape(ui().sourceNotFound(id))}</span>`;
}).join(' · ');
function coreStatFoot(row, fallbackText) {
  const s = ui();
  if (!row || row.mode === 'none' || row.mode === 'optional') return fallbackText;
  if (row.deficit === null) return s.coreTarget(fmt(row.target));
  if (row.deficit > 0) return s.coreTargetDeficit(fmt(row.target), fmt(row.deficit));
  return s.coreTargetReached(fmt(row.target));
}
function dashboard() {
  const s = ui(), p = profile(), preset = active(), a = analyze(preset, p), upgrades = sortUpgrades(a.rows, sort), list = presets();
  const castleRow = a.rows.find(r => r.unitId === 'castle');
  const taRow = a.rows.find(r => r.unitId === 'town-archers');
  const allDeckRows = a.rows.filter(r => !isCoreUnit(r.unitId));
  const deckRows = allDeckRows.filter(r => isOverviewUnit(unitById(catalog, r.unitId))).sort((x, y) => rowOrderGroup(x, unitById(catalog, x.unitId)) - rowOrderGroup(y, unitById(catalog, y.unitId)) || x.priority - y.priority);
  const needs = deckRows.filter(r => r.deficit > 0).length, reached = deckRows.filter(r => ['ready', 'over'].includes(r.status)).length;
  const readiness = a.readiness === null ? '—' : Math.floor(a.readiness);
  const visible = deckRows.filter(r => filter === 'all' || (filter === 'attention' ? r.deficit > 0 : filter === 'ready' ? ['ready', 'over'].includes(r.status) : r.mode === 'none' || r.mode === 'optional'));
  return heading(s.dashEyebrow, s.dashTitle, s.dashSub,
      `<button class="button secondary" data-action="snapshot">${icon('save')} ${s.btnSaveSnapshot}</button><button class="button primary" data-action="profile">${icon('edit')} ${s.btnUpdateProgress}</button>`) +
    `<section class="stats-grid" aria-label="${escape(s.statAria)}">
      <div class="stat-card"><div class="stat-label">${icon('flag')} ${s.statWaveLabel}</div><div class="stat-value">${fmt(p.wave)}</div><div class="stat-foot">${s.statWaveFoot} <button class="text-button" data-action="profile" aria-label="${escape(s.statWaveEditAria)}">${icon('edit')}</button></div></div>
      <div class="stat-card"><div class="stat-label">${icon('castle')} ${s.statCastleLabel}</div><div class="stat-value">${fmt(p.levels.castle)}</div><div class="stat-foot"><span>${escape(coreStatFoot(castleRow, s.coreBaseCastle))}</span><button class="text-button" data-action="level" data-id="castle" aria-label="${escape(s.statCastleEditAria)}">${icon('edit')}</button></div></div>
      <div class="stat-card"><div class="stat-label">${icon('bow')} TOWN ARCHERS</div><div class="stat-value">${fmt(p.levels['town-archers'])}</div><div class="stat-foot"><span>${escape(coreStatFoot(taRow, s.coreTownArchers))}</span><button class="text-button" data-action="level" data-id="town-archers" aria-label="${escape(s.statTaEditAria)}">${icon('edit')}</button></div></div>
      <div class="stat-card readiness-stat"><div><div class="stat-label">${s.statReadinessLabel}</div><div class="stat-value">${readiness}<small>${a.readiness === null ? '' : '%'}</small></div><div class="stat-foot">${s.statReadinessGoals(a.known, a.total)} · ${list.length ? `<label class="sr-only" for="preset-select">${s.selectPresetAria}</label><select id="preset-select" class="inline-select">${list.map(x => `<option value="${escape(x.id)}" ${x.id === preset.id ? 'selected' : ''}>${escape(x.name)}</option>`).join('')}</select>` : `<button class="text-button" data-action="new-preset">${s.btnCreatePresetInline}</button>`}</div></div><div class="ring" style="--progress:${a.readiness ?? 0}"><span>${icon('shield')}</span></div></div>
    </section>
    ${state.migrationNotes?.length ? `<div class="notice amber-note"><span>${s.migrationBanner(state.migrationNotes.length)}</span></div>` : ''}
    <section class="roster-coverage"><strong>${s.rosterCoverageTitle}</strong>${slotSummary(allDeckRows)}<p>${s.rosterCoverageSub}</p></section>
    ${a.rows.some(r=>r.promotionMismatch || r.targetAboveCap) ? `<div class="notice amber-note">${s.mismatchWarning}</div>` : ''}
    ${preset.status === 'archived' ? `<div class="notice amber-note">${s.archivedWarning}</div>` : ''}
    <div class="dashboard-grid">
      <div class="roster">
        <div class="section-heading"><div><h2>${s.yourRoster} <span class="count">${deckRows.length}</span></h2><p>${s.yourRosterSub}</p></div><div class="segmented" aria-label="${escape(s.viewAria)}"><button data-view="cards" class="${view === 'cards' ? 'selected' : ''}" aria-label="${escape(s.viewCardsAria)}" aria-pressed="${view === 'cards'}">${icon('grid')}</button><button data-view="table" class="${view === 'table' ? 'selected' : ''}" aria-label="${escape(s.viewTableAria)}" aria-pressed="${view === 'table'}">${icon('list')}</button></div></div>
        <div class="filter-tabs" aria-label="${escape(s.filterAria)}">${[['all',s.filterAll,deckRows.length],['attention',s.filterAttention,needs],['ready',s.filterReady,reached],['support',s.filterSupport,deckRows.filter(r => ['none','optional'].includes(r.mode)).length]].map(([id,name,count])=>`<button class="${filter === id ? 'selected' : ''}" data-filter="${id}" aria-pressed="${filter === id}">${name} <span>${count}</span></button>`).join('')}</div>
        ${visible.length ? view === 'cards' ? `<div class="unit-grid">${visible.map(unitCard).join('')}</div>` : tableView(visible) : `<div class="empty small">${list.length ? s.emptyCategoryUnits : s.emptyNoPresetsYet}</div>`}
        <div class="method-note">${icon('info')}<p>${s.methodNoteHtml}</p></div>
      </div>
      <aside class="insights">
        <section class="panel upgrades-panel"><div class="panel-title"><span class="accent-icon">${icon('up')}</span><h2>${s.upgradesTitle}</h2></div><p class="muted">${s.upgradesSub}</p>
          <label class="sort-label" for="sort-select">${s.sortLabel} <select id="sort-select"><option value="relative" ${sort === 'relative' ? 'selected' : ''}>${s.sortRelative}</option><option value="absolute" ${sort === 'absolute' ? 'selected' : ''}>${s.sortAbsolute}</option><option value="priority" ${sort === 'priority' ? 'selected' : ''}>${s.sortPriority}</option></select></label>
          ${upgrades.length ? `<ol class="upgrade-list">${upgrades.slice(0, 5).map((r, i) => `<li><span class="rank">${i + 1}</span><div class="upgrade-body"><div><strong>${escape(r.name)}</strong><span class="deficit">+${fmt(r.deficit)}</span></div><small>${fmt(r.current)} <span>→</span> ${fmt(r.target)} <span>·</span> ${s.toTargetPct(Math.round((1 - r.progress) * 100))}</small><div class="progress ${r.status}"><span style="width:${Math.min(100, r.progress * 100)}%"></span></div></div></li>`).join('')}</ol>` : `<div class="empty small">${icon(a.complete ? 'check' : 'edit')}<strong>${a.complete ? s.allTargetsReachedTitle : s.addYourLevelsTitle}</strong><span>${a.complete ? s.allTargetsReachedSub : s.addYourLevelsSub}</span></div>`}
          <button class="button full secondary" data-action="edit-active">${icon('sliders')} ${s.btnConfigureTargets} ${icon('arrow')}</button>
        </section>
        <div class="source-strip">${icon('book')}<div><strong>${s.sourceStripTitle}</strong><span>${sourceLinks(preset) || s.customUserPreset}</span></div></div>
      </aside>
    </div>`;
}
function unitCard(r) {
  const s = ui();
  const percentage = r.progress === null ? '—' : `${Math.round(r.progress * 100)}%`;
  const u = unitById(catalog, r.unitId);
  const hasLevel = supportsLevel(u);
  const roleLine = supportsRole(u) ? `${escape(r.role)}${r.promotion ? ` <span>·</span> ${s.targetPrefix}: ${escape(r.promotion)}` : ''}` : (r.promotion ? `${s.targetPrefix}: ${escape(r.promotion)}` : '');
  return `<article class="unit-card ${r.status}">
    <div class="unit-card-top">${avatar(r)}<span class="badge ${r.status}"><span class="badge-dot"></span>${!hasLevel ? s.badgeNoUpgrades : s.statusLabels[r.status]}</span></div>
    <h3>${escape(r.name)}</h3>${roleLine ? `<div class="unit-role">${roleLine}</div>` : ''}
    ${r.promotion ? `<div class="promotion-status ${r.promotionMismatch?'warn':''}">${escape(s.currentPromotion(r.actualPromotion || s.notSelected.toLowerCase()))}</div>` : ''}
    ${r.targetAboveCap?`<div class="promotion-status warn">${escape(s.targetAboveCapWarn(fmtLevel(r.maxLevel, u)))}</div>`:''}
    ${r.currency?`<div class="unit-currency">${escape(s.currencyPrefix(r.currency))}</div>`:''}
    ${hasLevel ? `<div class="level-line"><strong>${fmtLevel(r.current, u)}</strong><button class="text-button" data-action="level" data-id="${escape(r.unitId)}" aria-label="${escape(s.editUnitLevelAria(r.name))}">${icon('edit')}</button></div>` : `<div class="level-line"><strong class="muted">${s.levelNotUpgradable}</strong></div>`}
    ${!hasLevel ? `<div class="no-target">${icon('shield')} ${s.unitNoLevelUpgrades}</div><div class="unit-bottom"><span>${s.noLevel}</span><button class="text-button" data-action="details" data-id="${escape(r.unitId)}" aria-label="${escape(s.unitDetailsAria(r.name))}">${icon('info')}</button></div>` : r.mode === 'none' || r.mode === 'optional' ? `<div class="no-target">${icon('shield')} ${r.mode === 'optional' ? s.optionalUnitLabel : s.targetDefinedByBuild}</div><div class="unit-bottom"><span>${s.noNumericTargetSet}</span><button class="text-button" data-action="details" data-id="${escape(r.unitId)}" aria-label="${escape(s.unitDetailsAria(r.name))}">${icon('info')}</button></div>` :
      `<div class="target-line"><span>${s.targetLabel} <b>${fmtLevel(r.target, u)}</b></span><strong>${percentage}</strong></div><div class="progress ${r.status}" role="progressbar" aria-label="${escape(s.progressAria(r.name))}" ${r.progress === null ? '' : `aria-valuenow="${Math.min(100, Math.round(r.progress * 100))}"`} aria-valuemin="0" aria-valuemax="100"><span style="width:${r.progress === null ? 0 : Math.min(100, r.progress * 100)}%"></span></div>
      <div class="unit-bottom"><span class="${r.status}">${r.deficit === null ? s.enterWaveAndLevel : r.deficit > 0 ? s.deficitToTarget(fmt(r.deficit)) : r.difference > 0 ? s.aboveTargetBy(fmt(r.difference)) : s.targetReachedText}</span><span>${r.mode === 'ratio' ? `× ${ratio(r.value)}` : 'Fixed'}</span></div>`}
    ${supportsEquipment(u) ? `<button class="text-button equipment-link" data-action="open-equipment" data-id="${escape(r.unitId)}">${icon('sword')} ${equipmentText().title} · ${['weapon','accessory'].filter(slot => pEquipment(r.unitId)?.[slot]).length}/2</button>` : ''}
  </article>`;
}
const pEquipment = id => profile().equipment?.[id];
function tableView(rows) {
  const s = ui();
  return `<div class="table-wrap"><table><thead><tr><th>${s.tableUnit}</th><th>${s.tableCurrent}</th><th>${s.tableTarget}</th><th>${s.tableRatioNow}</th><th>${s.tableDiff}</th><th>${s.tableStatus}</th></tr></thead><tbody>${rows.map(r => { const u = unitById(catalog, r.unitId); return `<tr><th>${supportsLevel(u) ? `<button class="text-button" data-action="level" data-id="${escape(r.unitId)}">${escape(r.name)}</button>` : escape(r.name)}</th><td>${fmtLevel(r.current, u)}</td><td>${fmtLevel(r.target, u)}</td><td>${ratio(r.actualRatio)}</td><td>${signed(r.difference)}</td><td><span class="badge ${r.status}">${!supportsLevel(u) ? s.badgeNoUpgrades : s.statusLabels[r.status]}</span></td></tr>`; }).join('')}</tbody></table></div>`;
}
function presetPage() {
  if (draft) return editorPage();
  const s = ui(), list = presets();
  return heading(s.presetsEyebrow, s.presetsTitle, s.presetsSub,
    `<button class="button primary" data-action="new-preset">${icon('plus')} ${s.btnNewPreset}</button>`) +
    (list.length ? `<div class="preset-grid">${list.map(p => `<article class="panel preset-card"><div class="preset-symbol ${p.status === 'archived' ? 'amber' : ''}">${icon(p.id.includes('lightning') ? 'bolt' : 'sliders')}</div><div class="preset-meta"><span class="badge ${p.status === 'archived' ? 'close' : p.status === 'custom' ? 'over' : 'ready'}">${p.status === 'archived' ? s.badgeArchived : p.status === 'custom' ? s.badgeCustom : s.badgeCommunity}</span><span>v${escape(p.version)}</span></div><h2>${escape(p.name)}</h2><p>${escape(p.description)}</p><div class="preset-info">${s.unitsInRoster((Object.values(p.variants)[0]?.filter(e => !isCoreUnit(e.unitId)).length) ?? 0)} <span>·</span> ${escape(p.updated)}</div><div class="preset-source">${sourceLinks(p)}</div><details><summary>${s.versionHistory}</summary><ul>${p.changelog.map(c => `<li>${escape(c)}</li>`).join('')}</ul></details><div class="preset-actions"><button class="button ${p.id === state.activePreset ? 'secondary' : 'primary'}" data-action="use-preset" data-id="${escape(p.id)}">${p.id === state.activePreset ? icon('check') + ' ' + s.btnSelected : s.btnUsePreset}</button><button class="button secondary" data-action="clone-preset" data-id="${escape(p.id)}">${icon('copy')} ${s.btnClone}</button>${p.status === 'custom' ? `<button class="icon-button" data-action="edit-preset" data-id="${escape(p.id)}" aria-label="${escape(s.editPresetAria(p.name))}">${icon('edit')}</button><button class="icon-button" data-action="delete-preset" data-id="${escape(p.id)}" aria-label="${escape(s.deletePresetAria(p.name))}">${icon('trash')}</button>` : ''}</div></article>`).join('')}</div>` :
    `<div class="empty panel"><div class="empty-symbol">${icon('sliders')}</div><h2>${s.emptyPresetsTitle}</h2><p>${s.emptyPresetsSub}</p><button class="button primary" data-action="new-preset">${icon('plus')} ${s.btnNewPreset}</button></div>`);
}
function editorPage() {
  const s = ui();
  draft.variants[draftKey] = ensureCoreEntries(draft.variants[draftKey] ?? [], catalog);
  const rows = draft.variants[draftKey];
  const editableCategories = catalog.categories.filter(c => !['army', 'castle'].includes(c.id));
  if (editorCategory !== 'all' && !editableCategories.some(c => c.id === editorCategory)) editorCategory = 'all';
  const indexedRows = rows.map((r, i) => ({ r, i, kind: unitById(catalog, r.unitId)?.kind ?? 'unclassified' }));
  const coreRows = indexedRows.filter(x => isCoreUnit(x.r.unitId));
  const deckRows = indexedRows.filter(x => !isCoreUnit(x.r.unitId));
  const visibleRows = editorCategory === 'all' ? deckRows : deckRows.filter(x => x.kind === editorCategory);
  const activeCat = editableCategories.find(c => c.id === editorCategory);
  return heading(s.editorEyebrow, s.editorTitle, s.editorSub,
    `<button class="button secondary" data-action="cancel-editor">${s.btnCancel}</button><button class="button primary" data-action="save-preset">${icon('save')} ${s.btnSavePreset}</button>`) +
    `<form id="preset-form"><section class="panel editor-meta"><label>${s.fieldPresetName}<input name="presetName" value="${escape(draft.name)}" maxlength="100" required></label><label>${s.fieldPresetVersion}<input name="presetVersion" value="${escape(draft.version)}" maxlength="40" required></label><label class="wide">${s.fieldPresetDesc}<textarea name="presetDescription" maxlength="2000" rows="2">${escape(draft.description)}</textarea></label></section>
      <div class="section-heading"><h2>${s.coreStatsHeading}</h2><span class="muted">${s.coreStatsSub}</span></div>
      <div class="editor-rows">${coreRows.map(({r,i}) => `<fieldset class="editor-row core-row" data-index="${i}"><legend class="sr-only">${escape(r.name)}</legend><div class="editor-row-top"><strong>${escape(r.name)}</strong><span class="mini-tag">${s.coreStatTag}</span></div><div class="entry-fields">
        <label>${s.fieldTargetMode}<select data-field="mode">${options(catalog.targetModes,r.mode)}</select></label>
        <label>${r.mode==='ratio'?'Ratio':r.mode==='fixed'?s.fieldLevel:s.fieldNumericTarget}<input data-field="value" type="number" value="${r.value ?? ''}" min="${r.mode==='ratio'?'0.000001':'1'}" max="${r.mode==='ratio'?'100':levelLimit(unitById(catalog,r.unitId))}" step="${r.mode==='ratio'?'any':'1'}" ${['none','optional'].includes(r.mode)?'disabled':'required'}></label>
        <label class="entry-note">${s.fieldNotes}<textarea data-field="notes" maxlength="2000" rows="2">${escape(r.notes)}</textarea></label>
      </div></fieldset>`).join('')}</div>
      <div class="section-heading"><h2>${s.deckCompositionHeading}</h2><span class="muted">${s.deckCompositionSub}</span></div>
      ${slotSummary(rows)}
      <div class="filter-tabs category-tabs" aria-label="${escape(s.presetCategoriesAria)}">
        <button type="button" data-editor-category="all" class="${editorCategory === 'all' ? 'selected' : ''}">${s.filterAll} <span>${deckRows.length}</span></button>
        ${editableCategories.filter(c => c.id !== 'unclassified' || deckRows.some(x => x.kind === 'unclassified')).map(c => {
          const used = deckRows.filter(x => x.kind === c.id).length;
          return `<button type="button" data-editor-category="${escape(c.id)}" class="${editorCategory === c.id ? 'selected' : ''}">${escape(c.name)} <span>${used}${c.slotLimit === null ? '' : `/${c.slotLimit}`}</span></button>`;
        }).join('')}
      </div>
      <div class="editor-toolbar"><p>${s.editorDragHint}</p><div><button type="button" class="button secondary" data-action="add-entry">${icon('plus')} ${activeCat ? s.btnAddInCategory(escape(activeCat.name)) : s.btnAddUnit}</button></div></div>
      <div class="editor-rows">${visibleRows.map(({r,i,kind}) => { const u = unitById(catalog,r.unitId); return `<fieldset class="editor-row" data-index="${i}" draggable="true"><legend class="sr-only">${escape(r.name)}</legend><div class="editor-row-top"><span class="row-number">⋮⋮ <b>${i+1}</b></span><strong>${escape(r.name)}</strong><div class="row-controls"><button type="button" class="icon-button" data-action="move-up" data-index="${i}" aria-label="${escape(s.moveUpAria(r.name))}" ${i===0?'disabled':''}>↑</button><button type="button" class="icon-button" data-action="move-down" data-index="${i}" aria-label="${escape(s.moveDownAria(r.name))}" ${i===rows.length-1?'disabled':''}>↓</button><button type="button" class="icon-button" data-action="remove-entry" data-index="${i}" aria-label="${escape(s.removeUnitAria(r.name))}">${icon('trash')}</button></div></div><div class="entry-fields">
        <label>${s.fieldBaseUnit}<select data-field="unitId">${options(units.filter(x=>!isCoreUnit(x.id)&&(editorCategory==='all'||x.kind===kind)&&(x.id===r.unitId || !rows.some(e=>e.unitId===x.id))),r.unitId)}</select></label>
        ${roleControl(r.unitId,r.roleId,'data-field="roleId"',s.fieldRole)}
        ${promotionControl(r.unitId,r.promotionId,'data-field="promotionId"',s.fieldRecPromotion)}
        ${!supportsPromotion(u)?`<div class="no-promotion">${s.noPromotionsConfigured}</div>`:''}
        ${!supportsLevel(u) ? `<div class="no-promotion">${s.levelNotUpgradable}</div>` : isFixedCapOnlyUnit(u) ? `<label>${s.fieldLevel}${levelCapLabel(u)}<input data-field="value" type="number" value="${r.value ?? ''}" min="${minLevel(u) || 1}" max="${levelLimit(u)}" step="1" placeholder="${escape(s.noTargetPlaceholder)}"></label>` : `<label>${s.fieldTargetMode}<select data-field="mode">${options(catalog.targetModes,r.mode)}</select></label>
        <label>${r.mode==='ratio'?'Ratio':r.mode==='fixed'?`${s.fieldLevel}${levelCapLabel(u)}`:s.fieldNumericTarget}<input data-field="value" type="number" value="${r.value ?? ''}" min="${r.mode==='ratio'?'0.000001':minLevel(u)||1}" max="${r.mode==='ratio'?'100':levelLimit(u)}" step="${r.mode==='ratio'?'any':'1'}" ${['none','optional'].includes(r.mode)?'disabled':'required'}></label>`}
        <label class="entry-note">${s.fieldNotes}<textarea data-field="notes" maxlength="2000" rows="2">${escape(r.notes)}</textarea></label>
      </div></fieldset>`; }).join('')}</div>
      ${!visibleRows.length ? `<div class="empty">${deckRows.length ? s.emptyEditorCategory(escape(activeCat?.name ?? '')) : s.emptyEditorAll}</div>` : ''}
    </form><div class="method-note">${icon('info')}<p>${s.editorFooterNote}</p></div>`;
}
function historyPage() {
  const s = ui();
  const snaps = [...state.snapshots].sort((a,b) => Date.parse(a.createdAt)-Date.parse(b.createdAt));
  if (!snaps.length) return heading(s.historyEyebrow, s.historyEmptyTitle, s.historyEmptySub,
    `<button class="button primary" data-action="snapshot">${icon('plus')} ${s.btnSaveSnapshot}</button>`) +
    `<div class="empty panel history-empty"><div class="empty-symbol">${icon('clock')}</div><h2>${s.historyEmptyCardTitle}</h2><p>${s.historyEmptyCardSub}</p><button class="button secondary" data-action="profile">${s.btnUpdateMyProfile}</button></div>`;
  if (!snaps.some(x=>x.id===compareA)) compareA=snaps[0].id;
  if (!snaps.some(x=>x.id===compareB)) compareB=snaps.at(-1).id;
  const a=snaps.find(x=>x.id===compareA), b=snaps.find(x=>x.id===compareB);
  const c=compareSnapshots(a,b);
  const nameOf=id=>unitById(b.catalog??catalog,id)?.name ?? unitById(a.catalog??catalog,id)?.name ?? id;
  return heading(s.historyEyebrow, s.historyTitle, s.historySub(snaps.length),
    `<button class="button primary" data-action="snapshot">${icon('plus')} ${s.btnSaveSnapshot}</button>`) +
    `<section class="panel chart-panel"><div class="section-heading"><h2>${s.chartHeading}</h2><span class="mini-tag">${s.chartTag}</span></div>${waveChart(snaps)}</section>
    ${snaps.length > 1 ? `<section class="panel comparison"><div class="section-heading"><h2>${s.compareHeading}</h2><span class="muted">${s.compareSub}</span></div><div class="compare-selectors">${[['compare-a',s.compareFrom,a],['compare-b',s.compareTo,b]].map(([id,label,sel])=>`<label>${label}<select id="${id}">${snaps.map(sn=>`<option value="${escape(sn.id)}" ${sn.id===sel.id?'selected':''}>${escape(sn.label)} · ${fmt(sn.profile.wave)} wave · ${date(sn.createdAt)}</option>`).join('')}</select></label>`).join('')}</div>
    ${c.days<=0 ? `<div class="notice amber-note">${s.compareOrderNotice}</div>` : `<div class="comparison-stats"><div><span>${s.statWavesCleared}</span><strong>${signed(c.waveDelta)}</strong><small>${fmt(a.profile.wave)} → ${fmt(b.profile.wave)}</small></div><div><span>${s.statWavesPerDay}</span><strong>${fmt(c.wavesPerDay)}</strong><small>${s.statOverDays(ratio(c.days))}</small></div><div><span>${s.statPresetReadiness}</span><strong>${[a,b].map(sn=>{const r=analyze(active(),sn.profile).readiness;return r===null?'—':`${Math.floor(r)}%`;}).join(' → ')}</strong><small>${s.statPresetReadinessSub}</small></div></div>
    <div class="table-wrap"><table><thead><tr><th>${s.tableUnit}</th><th>${s.compareFrom}</th><th>${s.compareTo}</th><th>${s.tableIncrement}</th><th>${s.tableLevelsPerDay}</th><th>${s.tableRatioFromTo}</th></tr></thead><tbody>${c.units.map(u=>`<tr><th>${escape(nameOf(u.id))}</th><td>${fmt(u.from)}</td><td>${fmt(u.to)}</td><td class="${u.delta>0?'accent-text':''}">${signed(u.delta)}</td><td>${u.delta===null?'—':fmt(u.delta/c.days)}</td><td>${ratio(u.ratioFrom)} → ${ratio(u.ratioTo)}</td></tr>`).join('')}</tbody></table></div>`}</section>` : `<div class="notice">${s.needSecondSnapshotNotice}</div>`}
    <section class="panel"><h2>${s.savedSnapshotsHeading}</h2><div class="snapshot-list">${[...snaps].reverse().map(sn=>`<div><span class="snapshot-icon">${icon('clock')}</span><div><strong>${escape(sn.label)}</strong><small>${date(sn.createdAt)} · ${escape(sn.preset.name)} v${escape(sn.preset.version)}</small></div><b>${fmt(sn.profile.wave)} <small>wave</small></b><button class="icon-button" data-action="delete-snapshot" data-id="${escape(sn.id)}" aria-label="${escape(s.deleteSnapshotAria(sn.label))}">${icon('trash')}</button></div>`).join('')}</div></section>`;
}
function waveChart(snaps) {
  const s = ui();
  const points=snaps.filter(sn=>sn.profile.wave!==null);
  if(points.length<2) return `<div class="empty small">${s.chartEmpty}</div>`;
  const min=Math.min(...points.map(sn=>sn.profile.wave)), max=Math.max(...points.map(sn=>sn.profile.wave)), start=Date.parse(points[0].createdAt), end=Date.parse(points.at(-1).createdAt);
  const coords=points.map(sn=>({x:70+(Date.parse(sn.createdAt)-start)/Math.max(1,end-start)*850,y:180-(sn.profile.wave-min)/Math.max(1,max-min)*145,s:sn}));
  const line=coords.map(p=>`${p.x},${p.y}`).join(' ');
  return `<div class="chart"><svg viewBox="0 0 960 220" role="img" aria-label="${escape(s.chartAria(fmt(points[0].profile.wave), fmt(points.at(-1).profile.wave)))}"><defs><linearGradient id="chart-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#b8f178" stop-opacity=".2"/><stop offset="100%" stop-color="#b8f178" stop-opacity="0"/></linearGradient></defs>${[35,107,180].map((y,i)=>`<line x1="70" x2="920" y1="${y}" y2="${y}" stroke="#2b3631" stroke-dasharray="3 5"/><text x="0" y="${y+4}" fill="#97a59c" font-size="12">${fmt(max-(max-min)*i/2)}</text>`).join('')}<polygon points="70,190 ${line} 920,190" fill="url(#chart-fill)"/><polyline points="${line}" fill="none" stroke="#b8f178" stroke-width="3"/>${coords.map(p=>`<circle cx="${p.x}" cy="${p.y}" r="4" fill="#b8f178"><title>${escape(date(p.s.createdAt))}: ${fmt(p.s.profile.wave)}</title></circle>`).join('')}<text x="70" y="215" fill="#97a59c" font-size="12">${escape(new Date(start).toLocaleDateString(getLocale()))}</text><text x="920" y="215" text-anchor="end" fill="#97a59c" font-size="12">${escape(new Date(end).toLocaleDateString(getLocale()))}</text></svg></div>`;
}
function sourcesPage() {
  const s = ui(), lang = getLang();
  return heading(s.sourcesEyebrow, s.sourcesTitle, s.sourcesSub) +
    `<section class="panel methodology"><h2>${s.methodHeading}</h2><div class="formula">Target level = ceil(current wave × target ratio)</div><p>${s.methodIntro}</p><div class="method-columns"><div><h3>${s.methodCol1Title}</h3><p>${s.methodCol1Body}</p></div><div><h3>${s.methodCol2Title}</h3><p>${s.methodCol2Body}</p></div><div><h3>${s.methodCol3Title}</h3><p>${s.methodCol3Body}</p></div><div><h3>${s.methodCol4Title}</h3><p>${s.methodCol4Body}</p></div></div></section>
    <div class="section-heading"><h2>${s.sourceRegistryHeading}</h2><span class="muted">${s.sourceRegistryReviewed}</span></div><div class="sources-grid">${sources.map(raw => { const src = localizeSource(raw, lang); return `<article class="panel source-card"><span class="mini-tag">${escape(src.kind)}</span><h3><a href="${escape(src.url)}" target="_blank" rel="noopener noreferrer">${escape(src.title)} ↗</a></h3><div class="source-author">${escape(src.author)} · ${escape(src.published)}</div><p>${escape(src.summary)}</p><div class="source-limits">${icon('info')}<span>${escape(src.limitations)}</span></div></article>`; }).join('')}</div>
    <section class="panel"><h2>${s.updatingRecsHeading}</h2><p class="muted">${s.updatingRecsBody}</p></section>`;
}
function dataPage() {
  const s = ui();
  return heading(s.dataEyebrow, s.dataTitle, s.dataSub) +
    `<div class="data-grid"><section class="panel"><span class="accent-icon">${icon('download')}</span><h2>${s.backupHeading}</h2><p>${s.backupBody}</p><button class="button primary" data-action="export">${icon('download')} ${s.btnExportData}</button><small class="block muted">${s.lastSavedPrefix} ${state.updatedAt ? date(state.updatedAt) : s.notSavedYet}</small></section>
    <section class="panel"><span class="accent-icon">${icon('upload')}</span><h2>${s.restoreHeading}</h2><p>${s.restoreBody}</p><label class="button secondary file-button">${icon('upload')} ${s.btnChooseJson}<input type="file" id="import-file" accept=".json,application/json"></label><small class="block muted">${s.restoreHint}</small></section></div>
    ${corrupt !== null ? `<section class="panel"><h2>${s.corruptHeading}</h2><p>${s.corruptBody}</p><button class="button secondary" data-action="export-corrupt">${s.btnDownloadOriginal}</button><button class="button secondary" data-action="clear-corrupt">${s.btnStartFreshSave}</button></section>` : ''}
    ${state.migrationNotes?.length ? `<section class="panel"><h2>${s.migrationReportHeading}</h2><ul>${state.migrationNotes.map(n=>`<li>${escape(n)}</li>`).join('')}</ul><button class="button secondary" data-action="export-legacy">${s.btnDownloadV1}</button></section>` : ''}
    <section class="panel"><h2>${s.catalogConfigHeading}</h2><p>${s.catalogConfigBody}</p><p class="muted">${s.catalogConfigSub}</p><button class="button secondary" data-action="demo">${icon('target')} ${demo ? s.btnExitDemo : s.btnViewDemo}</button></section>`;
}
function showDialog(title, body, wide = false) {
  const modal=$('#modal'); modal.classList.toggle('wide-dialog',wide);
  modal.innerHTML=`<div class="dialog-heading"><h2>${title}</h2><button class="icon-button" data-action="close-modal" aria-label="${escape(ui().closeModalAria)}">${icon('close')}</button></div>${body}`;
  modal.showModal();
}
function startDialog() {
  const s = ui(), p = clone(state.profile);
  showDialog(s.startDialogTitle, `<form id="start-form"><p class="muted">${s.startDialogBody}</p><div class="form-grid"><label>${s.fieldProfileName}<input name="name" value="${escape(p.name)}" maxlength="100" required autofocus></label><label>${s.fieldCurrentWaveOpt}<input name="wave" type="number" min="1" max="1000000000" step="1" value="${p.wave ?? ''}" placeholder="${escape(s.placeholderLater)}"></label></div><p class="form-error" role="alert"></p><div class="dialog-actions"><button type="button" class="button secondary" data-action="close-modal">${s.btnCancel}</button><button class="button primary" type="submit">${icon('check')} ${s.btnCreateProfile}</button></div></form>`);
}
function profileDialog() {
  const s = ui(), p = demo ? clone(state.profile) : clone(profile());
  const a = analyze(active(), p);
  const rowMap = new Map(a.rows.map(r => [r.unitId, r]));
  const ids=[...new Set(entriesFor(active()).entries.map(e=>e.unitId))].filter(id => !isCoreUnit(id));
  const list=ids.map(id=>unitById(catalog,id)).filter(u => {
    if (!u) return false;
    const canUpdateLevel = supportsLevel(u) && !isMaxedUnit(u, p.levels[u.id]);
    return !isMaxedUnit(u, p.levels[u.id]) && (canUpdateLevel || supportsPromotion(u));
  }).sort((u1, u2) => {
    const r1 = rowMap.get(u1.id) ?? { mode: 'none', current: p.levels[u1.id] ?? null, status: 'untargeted', priority: 999 };
    const r2 = rowMap.get(u2.id) ?? { mode: 'none', current: p.levels[u2.id] ?? null, status: 'untargeted', priority: 999 };
    return rowOrderGroup(r1, u1) - rowOrderGroup(r2, u2) || (r1.priority ?? 999) - (r2.priority ?? 999);
  });
  const castleUnit = unitById(catalog, 'castle');
  const taUnit = unitById(catalog, 'town-archers');
  showDialog(s.profileDialogTitle, `<form id="profile-form"><p class="muted">${s.profileDialogBody}</p><div class="form-grid cols-4"><label>${s.fieldProfileName}<input name="name" value="${escape(p.name)}" maxlength="100" required></label><label>${s.fieldCurrentWave}<input name="wave" type="number" min="1" max="1000000000" step="1" value="${p.wave ?? ''}" placeholder="${escape(s.placeholderNoData)}"></label><label>${s.fieldCastleLevel}<input type="number" name="level:castle" value="${p.levels.castle ?? ''}" min="0" max="${levelLimit(castleUnit)}" step="1" placeholder="${escape(s.placeholderNoData)}"></label><label>${s.fieldTaLevel}<input type="number" name="level:town-archers" value="${p.levels['town-archers'] ?? ''}" min="0" max="${levelLimit(taUnit)}" step="1" placeholder="${escape(s.placeholderNoData)}"></label></div><div class="profile-unit-list">${list.map(u=>`<div class="profile-unit"><div><strong>${escape(u.name)}</strong><small>${escape(catalog.categories.find(c=>c.id===u.kind)?.name ?? '')}${u.currencyId?` · ${escape(catalog.currencies.find(c=>c.id===u.currencyId)?.name ?? '')}`:''}</small></div>${supportsLevel(u) && !isMaxedUnit(u, p.levels[u.id]) ? `<label>${s.fieldLevel}${levelCapLabel(u)}<input type="number" name="level:${u.id}" value="${p.levels[u.id] ?? ''}" min="${minLevel(u)}" max="${levelLimit(u)}" step="1" placeholder="${escape(s.placeholderNoData)}"></label>` : `<div class="no-promotion">${isMaxedUnit(u, p.levels[u.id]) ? s.maxLevelReached(fmtLevel(p.levels[u.id], u)) : s.levelNotUpgradable}</div>`}${promotionControl(u.id,p.promotions[u.id],`name="promotion:${u.id}"`,s.fieldActualPromotion)}</div>`).join('')}</div><p class="form-error" role="alert"></p><div class="dialog-actions"><button type="button" class="button secondary" data-action="close-modal">${s.btnCancel}</button><button class="button primary" type="submit">${icon('save')} ${s.btnSaveProfile}</button></div></form>`,true);
}
function captureDraft() {
  const f=$('#preset-form'); if(!f||!draft) return;
  draft.name=f.elements.presetName.value; draft.version=f.elements.presetVersion.value; draft.description=f.elements.presetDescription.value;
  f.querySelectorAll('.editor-row').forEach(el=>{
    const r=draft.variants[draftKey][Number(el.dataset.index)], oldId=r.unitId;
    el.querySelectorAll('[data-field]').forEach(input=>{
      if(input.dataset.field==='value') r.value=input.value===''?null:Number(input.value);
      else r[input.dataset.field]=input.dataset.field==='promotionId'?(input.value || null):input.value;
    });
    const u=unitById(catalog,r.unitId);
    if(r.unitId!==oldId){
      r.promotionId=null;
      if(isFixedCapOnlyUnit(u)) r.value=supportsLevel(u)?u.maxLevel:null;
    }
    r.name=u?.name ?? r.name;
    if(!supportsLevel(u)){
      r.mode=catalog.targetModes.find(m=>m.enabled && ['none','optional'].includes(m.id))?.id ?? 'none';
      r.value=null;
    } else if(isFixedCapOnlyUnit(u)){
      if(r.value!==null){r.mode='fixed';}
      else{r.mode=catalog.targetModes.find(m=>m.enabled && ['none','optional'].includes(m.id))?.id ?? 'none';r.value=null;}
    } else if(['none','optional'].includes(r.mode)) r.value=null;
  });
}
function openEditor(p, copy = false) {
  const s = ui();
  draft=clone(p); draftKey='general'; editorCategory='all';
  draft.variants = { general: ensureCoreEntries(draft.variants.general ?? Object.values(draft.variants)[0] ?? [], catalog) };
  if(copy){draft.id=`custom-${crypto.randomUUID()}`;draft.name=`${p.name} · ${s.copySuffix}`;draft.status='custom';draft.version='1.0.0';draft.changelog=[s.copyChangelog(p.name, p.version)];}
  page='presets'; location.hash='presets'; render();
}
function download(content, name) {
  const url=URL.createObjectURL(new Blob([content],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportState() { download(JSON.stringify(state,null,2),`gc-planner-${new Date().toISOString().slice(0,10)}.json`); }
async function action(name, button) {
  const s = ui(), id=button?.dataset.id;
  if (name === 'open-equipment') {
    if (demo) return startDialog();
    if (page === 'presets' && draft && !confirm(s.confirmLeaveEditor)) return;
    draft = null; equipmentEditor.select(id); page = 'equipment'; location.hash = 'equipment'; render(); return;
  }
  if (name.startsWith('equipment-')) {
    if (demo) return startDialog();
    if (equipmentEditor.action(name, button)) render();
    return;
  }
  if(name==='go-admin') {$('#modal').close();location.hash='admin';return;}
  if(name==='export-legacy'){const raw=localStorage.getItem(KEY+':backup-v1');if(raw)download(raw,'gc-planner-original-v1.json');else toast(s.toastNoV1Backup);return;}
  if(name==='close-modal') {$('#modal').close();return;}
  if(name==='start') return startDialog();
  if(name==='profile') return profileDialog();
  if(name==='level') {
    const u=unitById(catalog,id);
    if(!supportsLevel(u)) return;
    const e=entriesFor(active()).entries.find(e=>e.unitId===id) ?? { unitId: id, name: u?.name ?? id, notes: u?.notes ?? '' };
    if(demo) return startDialog();
    showDialog(escape(e.name),`<form id="level-form" data-id="${escape(id)}"><label>${s.levelDialogField}${levelCapLabel(u)}<input name="level" type="number" min="${minLevel(u)}" max="${levelLimit(u)}" step="1" value="${state.profile.levels[id]??''}" placeholder="${escape(s.placeholderNoData)}" autofocus></label>${promotionControl(id,state.profile.promotions[id],'name="promotion"',s.fieldActualPromotion)}<p class="muted">${escape(e.notes || u?.notes || '')}</p><p class="form-error" role="alert"></p><div class="dialog-actions"><button class="button primary">${s.btnSave}</button></div></form>`);return;
  }
  if(name==='details') {
    const e=entriesFor(active()).entries.find(e=>e.unitId===id);
    showDialog(escape(e.name),`<p>${escape(e.notes)}</p><p class="muted">${s.detailsDialogHint}</p>`);return;
  }
  if(name==='edit-active') {
    if(!presets().length) return action('new-preset', button);
    return openEditor(active(),active().status!=='custom');
  }
  if(name==='clone-preset'||name==='edit-preset') return openEditor(presets().find(p=>p.id===id),name==='clone-preset');
  if(name==='new-preset') return openEditor({id:`custom-${crypto.randomUUID()}`,name:s.defaultPresetName,version:'1.0.0',description:'',status:'custom',updated:new Date().toISOString().slice(0,10),sourceIds:[],changelog:[],variants:{general:ensureCoreEntries([],catalog)}});
  if(name==='cancel-editor') {if(!confirm(s.confirmCancelEditor))return;draft=null;render();return;}
  if(name==='save-preset') {
    captureDraft(); if(!$('#preset-form').reportValidity())return;
    validatePreset(draft,catalog);draft.updated=new Date().toISOString().slice(0,10);draft.changelog=[...draft.changelog,s.editChangelog(draft.updated)].slice(-100);
    const i=state.customPresets.findIndex(p=>p.id===draft.id);
    if(i<0){if(state.customPresets.length>=100)throw new Error(s.errMaxPresets);state.customPresets.push(clone(draft));}else state.customPresets[i]=clone(draft);
    state.activePreset=draft.id;draft=null;const saved=persist();render();toast(saved?s.toastPresetSaved:s.toastPresetInMemory);return;
  }
  if(name==='use-preset'){state.activePreset=id;persist();page='dashboard';location.hash='dashboard';render();return;}
  if(name==='delete-preset'){if(!confirm(s.confirmDeletePreset))return;state.customPresets=state.customPresets.filter(p=>p.id!==id);if(state.activePreset===id)state.activePreset=presets()[0]?.id ?? null;persist();render();return;}
  if(['move-up','move-down','remove-entry'].includes(name)) {
    captureDraft();const rows=draft.variants[draftKey],i=Number(button.dataset.index);
    if(name==='remove-entry'){if(isCoreUnit(rows[i]?.unitId))return;rows.splice(i,1);}
    else {const j=i+(name==='move-up'?-1:1);if(j>=0&&j<rows.length)[rows[i],rows[j]]=[rows[j],rows[i]];}
    draft.variants[draftKey]?.forEach((r,i)=>r.priority=i+1);render();return;
  }
  if(name==='add-entry') {
    captureDraft();if(draft.variants[draftKey].length>=100)throw new Error(s.errMaxUnitsInSet);
    const available=units.filter(u=>u.enabled && !isCoreUnit(u.id) && (editorCategory==='all'||u.kind===editorCategory) && !draft.variants[draftKey].some(e=>e.unitId===u.id) && (()=>{const c=catalog.categories.find(c=>c.id===u.kind);return c.slotLimit===null || draft.variants[draftKey].filter(e=>unitById(catalog,e.unitId)?.kind===u.kind).length<c.slotLimit;})());
    if(!available.length)throw new Error(editorCategory==='all'?s.errNoAvailableUnitsAll:s.errNoAvailableUnitsCat);
    const editableCats = catalog.categories.filter(c => !['army', 'castle'].includes(c.id));
    const cats=editorCategory==='all'?editableCats:editableCats.filter(c=>c.id===editorCategory);
    showDialog(s.addUnitDialogTitle,`<form id="entry-form"><label>${s.fieldBaseUnit}<select name="unit">${cats.map(c=>{const list=available.filter(u=>u.kind===c.id);return list.length?`<optgroup label="${escape(c.name)}">${options(list,null)}</optgroup>`:'';}).join('')}</select></label><p class="muted">${s.addUnitDialogHint}</p><p class="form-error" role="alert"></p><div class="dialog-actions"><button class="button primary">${s.btnAdd}</button></div></form>`);return;
  }
  if(name==='snapshot'){
    if(demo){toast(s.toastDemoSnapshot);return startDialog();}
    if(state.profile.wave===null) {toast(s.toastEnterWaveFirst);return profileDialog();}
    if(state.snapshots.length>=1000)throw new Error(s.errMaxSnapshots);
    showDialog(s.snapshotDialogTitle,`<form id="snapshot-form"><label>${s.fieldSnapshotLabel}<input name="label" value="${escape(s.defaultSnapshotLabel(fmt(state.profile.wave)))}" maxlength="100" required></label><p class="muted">${s.snapshotDialogHint}</p><div class="dialog-actions"><button class="button primary">${icon('save')} ${s.btnSave}</button></div></form>`);return;
  }
  if(name==='delete-snapshot'){if(!confirm(s.confirmDeleteSnapshot))return;state.snapshots=state.snapshots.filter(sn=>sn.id!==id);persist();render();return;}
  if(name==='export')return exportState();
  if(name==='export-corrupt')return download(corrupt,'gc-planner-recovery.json');
  if(name==='clear-corrupt'){if(!confirm(s.confirmClearCorrupt))return;corrupt=null;persist();render();return;}
  if(name==='demo'){demo=!demo;page='dashboard';location.hash='dashboard';render();return;}
}
document.addEventListener('input',event=>{if(page==='admin')admin.input(event);});
document.addEventListener('click',event=>{
  const adminButton=event.target.closest('[data-admin-action]');if(adminButton){event.preventDefault();admin.click(adminButton).then(changed=>{if(changed)render();}).catch(err=>toast(err.message));return;}

  const button=event.target.closest('[data-action],[data-view],[data-filter],[data-editor-category],[data-lang]');
  if(!button)return;
  if(button.dataset.lang){switchLanguage(button.dataset.lang);return;}
  if(button.dataset.action)action(button.dataset.action,button).catch(err=>toast(err.message));
  if(button.dataset.view){view=button.dataset.view;render();}
  if(button.dataset.filter){filter=button.dataset.filter;render();}
  if(button.dataset.editorCategory){captureDraft();editorCategory=button.dataset.editorCategory;render();}
});
document.addEventListener('submit',event=>{
  event.preventDefault();const f=event.target;if(f.id==='admin-form')return;
  if (f.id === 'equipment-form') {
    if (demo) { startDialog(); return; }
    if (equipmentEditor.save()) { const saved = persist(); render(); toast(saved ? equipmentText().saved : ui().toastSavedMemory); }
    else render();
    return;
  }
  const data=new FormData(f), s=ui();
  try {
    if(f.id==='start-form'){
      const p=clone(state.profile);p.name=String(data.get('name')).trim();p.wave=numberValue(data.get('wave'),{nullable:true,min:1});
      validateProfile(p,catalog);state.profile=p;demo=false;
    } else if(f.id==='profile-form'){
      const p=clone(state.profile);p.name=String(data.get('name')).trim();p.wave=numberValue(data.get('wave'),{nullable:true,min:1});
      for(const id of Object.keys(p.levels)){if(!supportsLevel(unitById(catalog,id)))delete p.levels[id];}
      for(const [key,value]of data){if(key.startsWith('level:')){const u=unitById(catalog,key.slice(6));if(supportsLevel(u))p.levels[key.slice(6)]=numberValue(value,{nullable:true,min:minLevel(u),max:levelLimit(u)});}if(key.startsWith('promotion:')){if(value)p.promotions[key.slice(10)]=value;else delete p.promotions[key.slice(10)];}}
      validateProfile(p,catalog);state.profile=p;demo=false;
    } else if(f.id==='level-form'){const u=unitById(catalog,f.dataset.id);if(supportsLevel(u)){const p=clone(state.profile);p.levels[f.dataset.id]=numberValue(data.get('level'),{nullable:true,min:minLevel(u),max:levelLimit(u)});if(supportsPromotion(u) && data.get('promotion')!==null){const promotion=data.get('promotion');if(promotion)p.promotions[f.dataset.id]=promotion;else delete p.promotions[f.dataset.id];}validateProfile(p,catalog);state.profile=p;}}
    else if(f.id==='entry-form'){
      const u=unitById(catalog,data.get('unit'));
      if(!u || !u.enabled)throw new Error(s.errSelectEnabledUnit);
      if(draft.variants[draftKey].some(e=>e.unitId===u.id))throw new Error(s.errUnitAlreadyInSet);
      const defaultFixedCap = isFixedCapOnlyUnit(u) && supportsLevel(u) && catalog.targetModes.some(m => m.id === 'fixed' && m.enabled);
      const entry={unitId:u.id,name:u.name,roleId:catalog.roles.find(r=>r.enabled)?.id,promotionId:null,mode:defaultFixedCap ? 'fixed' : (catalog.targetModes.find(m=>m.enabled && ['none','optional'].includes(m.id))?.id ?? 'none'),value:defaultFixedCap ? u.maxLevel : null,priority:draft.variants[draftKey].length+1,notes:''};
      validateDeck([...draft.variants[draftKey],entry],catalog);
      draft.variants[draftKey].push(entry);
      $('#modal').close();render();return;
    } else if(f.id==='snapshot-form'){
      const label=data.get('label').trim();if(!label)throw new Error(s.errEnterSnapshotLabel);
      state.snapshots.push({id:crypto.randomUUID(),label,createdAt:new Date().toISOString(),profile:clone(state.profile),preset:clone(active()),catalog:clone(catalog)});
    } else return;
    const saved=persist();$('#modal').close();render();toast(saved?s.toastSavedBrowser:s.toastSavedMemory);
  } catch(err){const error=f.querySelector('.form-error');if(error)error.textContent=err.message;else toast(err.message);}
});
document.addEventListener('change',async event=>{
  const el=event.target, s=ui();
  try{
    if (page === 'equipment' && equipmentEditor.change(event)) { render(); return; }
    if(page==='admin'){if(await admin.change(event))render();return;}
    if(el.id==='preset-select'){state.activePreset=el.value;persist();render();}
    if(el.id==='sort-select'){sort=el.value;render();}
    if(el.id==='compare-a'||el.id==='compare-b'){if(el.id==='compare-a')compareA=el.value;else compareB=el.value;render();}
    if(el.dataset.field==='mode'||el.dataset.field==='unitId'){captureDraft();render();}
    if(el.id==='import-file'){
      const file=el.files[0];if(!file)return;if(file.size>5*1024*1024)throw new Error(s.errFileOver5Mb);
      let imported=JSON.parse(await file.text());if(imported.schemaVersion===1)imported=migrateV1(imported,defaultCatalog);migrateEquipmentState(imported);syncCatalog(imported.catalog,defaultCatalog);validateState(imported,builtins);if(!imported.catalog)throw new Error(s.errMissingV2Catalog);
      showDialog(s.restoreDialogTitle,`<p>${s.restoreDialogMeta(escape(imported.profile.name), fmt(imported.profile.wave), imported.snapshots.length, imported.customPresets.length)}</p><p class="muted">${s.restoreDialogHint}</p><div class="dialog-actions"><button class="button secondary" data-action="export">${s.btnSaveCurrentCopy}</button><button class="button primary" id="confirm-import">${s.btnRestore}</button></div>`);
      $('#confirm-import').onclick=()=>{state=clone(imported);localizeCatalogData(state.catalog,getLang());catalog=state.catalog;units=catalog.units;admin.discard();equipmentEditor.discard();corrupt=null;demo=false;draft=null;const saved=persist();$('#modal').close();render();toast(saved?s.toastRestored:s.toastRestoredNoStorage);};
      el.value='';
    }
  }catch(err){toast(err.message);if(el.id==='import-file')el.value='';}
});
document.addEventListener('dragstart',e=>{
  const row=e.target.closest('.editor-row');if(!row)return;
  if(e.target.matches('input,textarea,select')){e.preventDefault();return;}
  captureDraft();dragIndex=Number(row.dataset.index);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(dragIndex));row.classList.add('dragging');
});
document.addEventListener('dragover',e=>{if(e.target.closest('.editor-row')&&dragIndex!==null)e.preventDefault();});
document.addEventListener('drop',e=>{
  const row=e.target.closest('.editor-row');if(!row||dragIndex===null)return;e.preventDefault();
  const rows=draft.variants[draftKey], [moved]=rows.splice(dragIndex,1);rows.splice(Number(row.dataset.index),0,moved);rows.forEach((r,i)=>r.priority=i+1);dragIndex=null;render();
});
document.addEventListener('dragend',()=>{dragIndex=null;document.querySelectorAll('.dragging').forEach(e=>e.classList.remove('dragging'));});
window.addEventListener('hashchange',()=>{
  const next=location.hash.slice(1);if(!['dashboard','presets','equipment','history','sources','data','admin'].includes(next))return;
  if(page==='equipment' && next!=='equipment') { if(equipmentEditor.hasChanges() && !confirm(equipmentText().leave)){location.hash='equipment';return;} equipmentEditor.discard(); }
  if(page==='admin'&&admin.hasChanges()&&next!=='admin'){if(!confirm(ui().confirmLeaveAdmin)){location.hash='admin';return;}admin.discard();}
  if(page==='presets'&&draft&&next!=='presets'){if(!confirm(ui().confirmLeaveEditor)){location.hash='presets';return;}draft=null;}
  page=next;render();window.scrollTo(0,0);
});
window.addEventListener('beforeunload',e=>{if(draft||admin?.hasChanges()||equipmentEditor.hasChanges()||storageError){e.preventDefault();e.returnValue='';}});
// Refresh other tabs; never silently overwrite an unsaved editor or an open form.
window.addEventListener('storage',e=>{
  if(e.key===LANG_STORAGE_KEY&&e.newValue){switchLanguage(e.newValue);return;}
  if(e.key!==KEY||!e.newValue)return;
  const s = ui();
  if(draft||admin?.hasChanges()||equipmentEditor.hasChanges()||$('#modal').open){toast(s.toastTabChangedHold);return;}
  try{const loaded=migrateEquipmentState(JSON.parse(e.newValue));syncCatalog(loaded.catalog,defaultCatalog);state=validateState(loaded,builtins);localizeCatalogData(state.catalog,getLang());catalog=state.catalog;units=catalog.units;admin.discard();equipmentEditor.discard();render();toast(s.toastTabSynced);}catch{toast(s.toastTabIncompatible);}
});
function syncCatalog(target, base) {
  if (!target?.units || !base?.units) return false;
  let changed = false;
  const deprecatedRemovals = ['death-worm'];
  for (const remId of deprecatedRemovals) {
    const idx = target.units.findIndex(u => u.id === remId);
    if (idx >= 0) {
      target.units.splice(idx, 1);
      changed = true;
    }
  }
  if (Array.isArray(target.categories) && Array.isArray(base.categories)) {
    for (const bc of base.categories) {
      const tc = target.categories.find(c => c.id === bc.id);
      if (!tc) {
        const bIdx = base.categories.findIndex(c => c.id === bc.id);
        const prevId = bIdx > 0 ? base.categories[bIdx - 1].id : null;
        const tIdx = prevId ? target.categories.findIndex(c => c.id === prevId) : -1;
        if (tIdx >= 0) target.categories.splice(tIdx + 1, 0, clone(bc));
        else target.categories.push(clone(bc));
        changed = true;
      } else {
        if (bc.id === 'castle-part' && tc.slotLimit === 4 && bc.slotLimit === 3) {
          tc.slotLimit = 3;
          changed = true;
        }
        if (bc.id === 'treasure' && tc.slotLimit === null && bc.slotLimit === 4) {
          tc.slotLimit = 4;
          tc.name = bc.name;
          changed = true;
        }
      }
    }
  }
  const names = new Set(target.units.map(u => u.name.trim().toLowerCase()));
  for (const bu of base.units) {
    const tu = target.units.find(u => u.id === bu.id);
    if (!tu) {
      if (!names.has(bu.name.trim().toLowerCase())) {
        target.units.push(clone(bu));
        names.add(bu.name.trim().toLowerCase());
        changed = true;
      }
    } else {
      if (bu.id.startsWith('altar-of-') && tu.kind === 'building' && bu.kind === 'altar') {
        tu.kind = 'altar';
        changed = true;
      }
      if (bu.kind === 'castle-base' && tu.kind === 'castle-part') {
        tu.kind = 'castle-base';
        changed = true;
      }
      if (bu.kind === 'treasure-weapon' && tu.kind === 'treasure') {
        tu.kind = 'treasure-weapon';
        changed = true;
      }
      if (['treasure', 'treasure-weapon', 'building', 'altar'].includes(bu.kind) && (tu.maxLevel === null || (bu.kind === 'altar' && tu.maxLevel === 21)) && bu.maxLevel !== null) {
        tu.maxLevel = bu.maxLevel;
        tu.notes = bu.notes;
        changed = true;
      }
      // Fill verified caps absent from older catalogs; preserve custom limits.
      if (['hero', 'tower', 'castle-part', 'castle-base'].includes(bu.kind) && bu.maxLevel !== null &&
          (tu.maxLevel == null || bu.kind === 'hero' && bu.maxLevel === 10000 && [21, 99].includes(tu.maxLevel))) {
        tu.maxLevel = bu.maxLevel;
        tu.notes = tu.notes.replaceAll('10,000+', '10,000').replaceAll('10 000+', '10 000');
        changed = true;
      }
      if (bu.kind === 'hero' && bu.maxLevel === 10000 && bu.currencyId === 'crystals' && [null, 'gold'].includes(tu.currencyId)) {
        tu.currencyId = 'crystals';
        changed = true;
      }
      if (bu.id === 'zeus' && tu.promotions.some(p => p.id === 'quick-charge')) {
        tu.promotions = clone(bu.promotions);
        changed = true;
      } else if (['hero', 'tower'].includes(tu.kind) && Array.isArray(bu.promotions)) {
        for (const bp of bu.promotions) {
          const existing = tu.promotions.find(p => p.id === bp.id);
          if (!existing) {
            tu.promotions.push(clone(bp));
            changed = true;
          } else if (bu.id === 'slinger' && bp.id === 'spear-slinger' && existing.name === 'Spear Slinger') {
            existing.name = bp.name;
            changed = true;
          }
        }
      }
    }
  }
  return changed;
}
async function init(){
  try {
    const savedLang = localStorage.getItem(LANG_STORAGE_KEY);
    if (savedLang && SUPPORTED_LANGS.includes(savedLang)) setLang(savedLang);
    else setLang('en');
  } catch {
    setLang('en');
  }
  syncDocumentMeta();
  const get=async name=>{const r=await fetch(`./data/${name}.json`);if(!r.ok)throw new Error(ui().errFetchFailed(name));return r.json();};
  const [p,c,s]=await Promise.all([get('presets'),get('catalog'),get('sources')]);
  builtins=p.presets;
  defaultCatalog=localizeCatalogData(validateCatalog(c), getLang());
  catalog=clone(defaultCatalog);
  units=catalog.units;
  sources=s;
  builtins.forEach(p=>validatePreset(p,catalog));
  state=initialState(catalog);
  admin=createAdmin({getCatalog:()=>catalog,escape,icon,download,toast,onSave:async c=>{const candidate={...state,catalog:c,updatedAt:new Date().toISOString()};validateState(candidate,builtins);if(corrupt!==null)throw new Error(ui().toastCorruptBlock);localStorage.setItem(KEY,JSON.stringify(candidate));state=candidate;catalog=c;units=c.units;storageError='';}});
  try{
    const raw=localStorage.getItem(KEY);
    if(raw){try{let loaded=JSON.parse(raw);if(loaded.schemaVersion===1){loaded=migrateV1(loaded,defaultCatalog);if(loaded.activePreset && !builtins.some(p=>p.id===loaded.activePreset) && !loaded.customPresets?.some(p=>p.id===loaded.activePreset))loaded.activePreset=loaded.customPresets?.[0]?.id ?? null;validateState(loaded,builtins);localStorage.setItem(KEY+':backup-v1',raw);localStorage.setItem(KEY,JSON.stringify(loaded));}migrateEquipmentState(loaded);let synced=migrateGlobalDh(loaded);synced=syncCatalog(loaded.catalog,defaultCatalog)||synced;
    if(loaded.profile?.levels){
      if(Object.hasOwn(loaded.profile.levels,'death-worm')){loaded.profile.levels.worm=Math.max(loaded.profile.levels.worm??0,loaded.profile.levels['death-worm']??0);delete loaded.profile.levels['death-worm'];synced=true;}
      if(Object.hasOwn(loaded.profile.levels,'ice-sorcerer')){loaded.profile.levels['ice-sorceress']=Math.max(loaded.profile.levels['ice-sorceress']??0,loaded.profile.levels['ice-sorcerer']??0);delete loaded.profile.levels['ice-sorcerer'];synced=true;}
    }
    if(loaded.profile?.promotions){
      if(Object.hasOwn(loaded.profile.promotions,'ice-sorcerer')){if(!loaded.profile.promotions['ice-sorceress'])loaded.profile.promotions['ice-sorceress']=loaded.profile.promotions['ice-sorcerer'];delete loaded.profile.promotions['ice-sorcerer'];synced=true;}
    }
    if(Array.isArray(loaded.customPresets)){
      for(const p of loaded.customPresets){
        if(!p?.variants)continue;
        for(const [k,rows]of Object.entries(p.variants)){
          const newRows=[];
          for(const row of rows){
            if(row.unitId==='death-worm'){synced=true;if(newRows.some(e=>e.unitId==='worm'))continue;newRows.push({...row,unitId:'worm',name:'Worm'});}
            else if(row.unitId==='ice-sorcerer'){synced=true;if(newRows.some(e=>e.unitId==='ice-sorceress'))continue;newRows.push({...row,unitId:'ice-sorceress',name:'Ice Sorcerer'});}
            else newRows.push(row);
          }
          p.variants[k]=newRows.map((r,i)=>({...r,priority:i+1}));
        }
      }
    }
    localizeCatalogData(loaded.catalog,getLang());if(loaded.activePreset && !builtins.some(p=>p.id===loaded.activePreset) && !loaded.customPresets?.some(p=>p.id===loaded.activePreset)){loaded.activePreset=loaded.customPresets?.[0]?.id ?? null;synced=true;}state=validateState(loaded,builtins);if(!state.catalog)throw new Error('Missing catalog');if(synced)localStorage.setItem(KEY,JSON.stringify(loaded));catalog=state.catalog;units=catalog.units;}catch{corrupt=raw;storageError=ui().toastCorruptLoaded;}}
    else demo=true;
  }catch{storageError=ui().toastStorageBlocked;}
  const hash=location.hash.slice(1);if(['dashboard','presets','equipment','history','sources','data','admin'].includes(hash))page=hash;
  render();
}
init().catch(err=>{$('#app').innerHTML=`<div class="loading"><strong>${escape(ui().loadFailedTitle)}</strong><span>${escape(err.message)}</span><p>${escape(ui().loadFailedHint)}</p></div>`;});
