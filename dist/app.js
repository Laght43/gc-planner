import { createId } from './ids.js';
import { clone, initialState, demoProfile, newProfile, validateState, validatePreset, validateProfile, numberValue,
  analyze as coreAnalyze, sortUpgrades, compareSnapshots, entriesFor, CORE_UNIT_IDS, ensureCoreEntries, ownedUnitIds,
  ratioTarget, ratioForLevel, recordAutoSnapshot, makeSnapshotRoom, snapshotProfile, progressSince, MAX_SNAPSHOTS } from './core.js';
import { createAccountPage, isTrackable } from './account-ui.js';
import { createPicker } from './picker-ui.js';
import { createOnboarding } from './onboarding-ui.js';
import { exportBuild, importBuild, encodeBuildLink, decodeBuildLink, buildFromAccount, fixedGoal, BUILD_LINK_PREFIX } from './build-share.js';

import { validateCatalog, unitById, promotionById, supportsPromotion, supportsRole, supportsLevel, slotUsage, validateDeck, minLevel, levelLimit } from './catalog.js';
import { getLang, setLang, startLang, getLocale, ui, LANG_STORAGE_KEY, SUPPORTED_LANGS, localizeCatalogData, STRINGS } from './i18n.js';
import { supportsEquipment } from './equipment.js';
import { applyOrbDraft } from './orbs.js';
import { createEquipmentEditor, equipmentText, equipmentSummary } from './equipment-ui.js';
import { prepareState } from './migrations.js';
import { parseBackup, serializeBackup, checkBackupSize } from './backups.js';
import { createSaveStore, SaveConflictError, SAVE_KEY } from './save-store.js';
import { createDataSafety } from './data-safety.js';
import { withGoldCosts, goldSummary, planBudget, parseGold, formatGold } from './economy.js';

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
const analyze = (preset, p) => { const a = coreAnalyze(preset, p, null, catalog); return { ...a, rows: withGoldCosts(a.rows, catalog) }; };
const fmtGold = n => n === null || n === undefined ? '—' : new Intl.NumberFormat(getLocale(), { notation: 'compact', maximumFractionDigits: 2 }).format(n);
const goldLabel = r => `${r.goldEstimate ? '≈ ' : ''}${fmtGold(r.goldCost)}`;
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
  save: '<path d="M4 3h13l4 4v14H3V3h1ZM7 3v6h9V3M7 21v-8h10v8"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  flag: '<path d="M5 21V4m0 0h12l-2.5 4 2.5 4H5"/>',
  coins: '<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/>',
  link: '<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
  minus: '<path d="M5 12h14"/>'
};
// Routes shown in the main navigation and those tucked into the settings menu.
const MAIN_ROUTES = ['dashboard', 'account', 'presets', 'history'];
const SETTINGS_ROUTES = ['data'];
const ROUTES = [...MAIN_ROUTES, ...SETTINGS_ROUTES];
// Equipment used to be its own page; old links land on the account, where gear is now edited.
const LEGACY_ROUTES = { equipment: 'account' };
const legacyRoute = hash => Object.hasOwn(LEGACY_ROUTES, hash) ? LEGACY_ROUTES[hash] : null;
// Secondary explanations stay one tap away instead of taking permanent space.
const hint = (label, body) => `<details class="hint"><summary>${icon('info')}<span>${label}</span></summary><div class="hint-body">${body}</div></details>`;
const icon = (name, extra = '') => `<svg class="icon ${extra}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${Object.hasOwn(icons, name) ? icons[name] : icons.target}</svg>`;
const KEY = SAVE_KEY;
// Version and report address come from boot.js, which also needs them when this file does not load.
const boot = window.gcBoot;
const browserStorage = { getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value) };
const dataSafety = createDataSafety({ storage: browserStorage, manager: window.navigator?.storage });
const saveStore = createSaveStore({
  storage: browserStorage,
  locks: window.navigator?.locks, indexedDB: window.indexedDB
});
let backupPending = false, saveConflict = false, saveInProgress = false;
// Inline account edits are written in the background: `quietSave` is the running chain, `quietAgain` asks it for one more pass.
let quietSave = null, quietAgain = false, quietAfterSave = false, dialogTitle = '', pendingBuild = null;
let builtins, units, sources, state, catalog, demo = false, page = 'dashboard', view = 'cards', filter = 'all', sort = 'relative';
let loadNotices = [];
let storageError = '', corrupt = null, draft = null, draftKey = 'general', editorCategory = 'all', dragIndex = null, compareA = '', compareB = '', toastTimer;
const equipmentEditor = createEquipmentEditor({
  getCatalog: () => catalog,
  getProfile: () => state.profile,
  // "One per deck" runes are checked against the active build.
  getDeckUnitIds: () => active().variants.general.map(e => e.unitId),
  escape,
  onSave: (id, loadout, orbDraft) => {
    const next = clone(state.profile);
    next.equipment = { ...next.equipment, [id]: loadout };
    applyOrbDraft(next, id, orbDraft);
    validateProfile(next, catalog);
    state.profile = next;
  }
});
const picker = createPicker({ getCatalog: () => catalog, escape, icon, toast: message => toast(message) });
const accountPage = createAccountPage({
  getCatalog: () => catalog,
  getProfile: () => profile(),
  getRows: () => analyze(active(), profile()).rows,
  getDelta: () => accountDelta(),
  escape, icon, fmt, fmtLevel, options,
  avatar: unit => avatar({ unitId: unit.id }),
  heading: (...args) => heading(...args),
  gear: unit => equipmentSummary(unit, profile(), { escape, icon })
});
const onboarding = createOnboarding({ getCatalog: () => catalog, escape, icon, avatar: unit => avatar({ unitId: unit.id }) });
// Local calendar date, like the day boundaries used for automatic snapshots.
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const presets = () => [...builtins, ...state.customPresets];
const emptyPreset = () => ({ id: 'empty-preset', name: ui().defaultPresetName, version: '1.0.0', description: '', status: 'custom', updated: today(), sourceIds: [], changelog: [], variants: { general: ensureCoreEntries([], catalog) } });
// The demo shows a working example: targets derived from the demo account at an earlier wave, so there are gaps to plan for.
const demoBuild = () => buildFromAccount({ ...demoProfile(), wave: 110000 }, catalog, { id: 'demo-build', name: ui().demoBuildName, today: today() }).preset;
const active = () => {
  const list = presets();
  const p = list.find(p => p.id === state.activePreset) ?? list[0] ?? (demo ? demoBuild() : emptyPreset());
  return { ...p, variants: { ...p.variants, general: ensureCoreEntries(p.variants.general ?? Object.values(p.variants)[0] ?? [], catalog) } };
};
const profile = () => demo ? demoProfile() : state.profile;
const avatar = row => {
  const u = units.find(u => u.id === row.unitId) ?? { icon: 'target', color: 'teal' };
  return `<span class="avatar ${u.color}">${icon(u.icon)}</span>`;
};
const go = id => { page = id; location.hash = id; render(); window.scrollTo(0, 0); };
const lockUi = locked => { for (const sel of ['#page-content', '#modal']) { const el = $(sel); if (locked) el?.setAttribute?.('inert', ''); else el?.removeAttribute?.('inert'); } };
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
  if (equipmentEditor.isOpen()) equipmentEditor.capture();
  setLang(nextLang);
  try { localStorage.setItem(LANG_STORAGE_KEY, nextLang); } catch {}
  localizeCatalogData(catalog, nextLang);
  if (state?.profile && [STRINGS.en.defaultProfileName, STRINGS.uk.defaultProfileName].includes(state.profile.name)) {
    state.profile.name = ui(nextLang).defaultProfileName;
  }
  syncDocumentMeta();
  render();
  if (equipmentEditor.isOpen()) showEquipment();
}
function toast(message) {
  $('#toast').textContent = message; $('#toast').classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 4500);
}
// Writes never overlap: a dialog save waits for a running inline save, and
// inline saves coalesce. `quiet` keeps the page interactive and the state
// object in place, so edits typed while the write is in flight are not lost.
async function persist(candidate = state, { allowRecovery = false, quiet = false } = {}) {
  const s = ui();
  // A dialog save waits for the running inline chain, so that chain may finish its passes.
  if(saveInProgress && !quiet) throw new Error(s.toastSaveInProgress);
  if (!quiet) { saveInProgress = true; lockUi(true); }
  let validated = false;
  try {
    if (!quiet && quietSave) await quietSave;
    if (corrupt !== null && !allowRecovery) { storageError = s.toastCorruptBlock; return false; }
    validateState(candidate, catalog, builtins);
    validated = true;
    const written = await saveStore.write(candidate, { backupOriginal: backupPending });
    if (quiet) { state.updatedAt = written.updatedAt; state.saveRevision = written.saveRevision; }
    else state = written;
    storageError = ''; saveConflict = false; backupPending = false;
    return true;
  } catch (err) {
    if(validated && !quiet)state=candidate;
    if (err instanceof SaveConflictError) saveConflict = true;
    storageError = saveConflict ? s.saveConflictBody : s.toastSaveFailed(err.message);
    toast(storageError); return false;
  } finally {
    if (!quiet) { saveInProgress = false; lockUi(false); if (quietAfterSave) { quietAfterSave = false; persistQuiet(); } }
  }
}
function persistQuiet() {
  if (quietSave) { quietAgain = true; return quietSave; }
  // An inline edit made while a dialog save is already writing is written right after it.
  if (saveInProgress) { quietAfterSave = true; return Promise.resolve(); }
  quietSave = (async () => {
    do { quietAgain = false; await persist(state, { quiet: true }); } while (quietAgain);
  })().catch(err => toast(err.message)).finally(() => { quietSave = null; });
  return quietSave;
}
function shell() {
  const s = ui(), lang = getLang();
  const navMeta = { dashboard: ['grid', s.navDashboard], account: ['user', s.navAccount], presets: ['sliders', s.navPresets], history: ['clock', s.navHistory],
    data: ['download', s.navData] };
  const titles = { dashboard: s.breadcrumbDashboard, account: s.breadcrumbAccount, presets: s.breadcrumbPresets, history: s.breadcrumbHistory, data: s.breadcrumbData };
  const current = id => page === id ? 'aria-current="page"' : '';
  $('#app').innerHTML = `
    <aside class="sidebar">
      <a class="brand" href="#dashboard">${icon('castle')}<span>GC <b>PLANNER</b><small>GROW. TRACK. PROGRESS.</small></span></a>
      <div class="nav-label">${s.navSpace}</div>
      <nav aria-label="${escape(s.navAria)}">${MAIN_ROUTES.map(id => { const [i, name, short] = navMeta[id]; return `<a href="#${id}" class="nav-item ${page === id ? 'active' : ''}" ${current(id)}>${icon(i)}<span class="${short ? 'nav-long' : ''}">${name}</span>${short ? `<span class="nav-short" aria-hidden="true">${short}</span>` : ''}${id === 'history' && state.snapshots.length ? `<small>${state.snapshots.length}</small>` : ''}</a>`; }).join('')}</nav>
      <div class="sidebar-bottom"><div class="local-note">${icon('shield')}<strong>${s.localNoteTitle}</strong><p>${s.localNoteSub}</p></div>
      <div class="sidebar-footer"><span class="dot"></span> ${s.fanProject} <span>v${boot?.version ?? ''}</span></div></div>
    </aside>
    <div class="workspace">
      <header class="topbar"><a class="topbar-brand" href="#dashboard" aria-label="GC Planner">${icon('castle')}</a><span class="breadcrumb"><span class="crumb-root">${s.breadcrumbSpace}</span><span class="crumb-sep">/</span><b>${titles[page]}</b></span>
        <div class="topbar-right">
          <div class="lang-switch" role="group" aria-label="${escape(s.langLabel)}">
            <button type="button" data-lang="en" class="${lang === 'en' ? 'selected' : ''}" aria-pressed="${lang === 'en'}">EN</button>
            <button type="button" data-lang="uk" class="${lang === 'uk' ? 'selected' : ''}" aria-pressed="${lang === 'uk'}">UA</button>
          </div>
          <span class="save-status ${storageError ? 'warn' : ''}" data-live="save-status">${saveStatusHtml()}</span>
          <details class="menu"><summary class="icon-button ${SETTINGS_ROUTES.includes(page) ? 'active' : ''}" aria-label="${escape(s.settingsAria)}">${icon('gear')}</summary><div class="menu-list">${SETTINGS_ROUTES.map(id => `<a href="#${id}" class="${page === id ? 'active' : ''}" ${current(id)}>${icon(navMeta[id][0])}<span>${navMeta[id][1]}</span></a>`).join('')}${boot ? `<a href="${escape(boot.feedbackLink(lang))}" target="_blank" rel="noopener noreferrer">${icon('flag')}<span>${s.reportProblem}</span></a><div class="menu-version">GC Planner v${boot.version}</div>` : ''}</div></details>
          <button class="profile-chip" data-action="profile">${profileChipHtml()}</button>
        </div>
      </header>
      <main id="main" tabindex="-1">
        ${storageError ? `<div class="notice danger">${icon('info')}<span>${escape(storageError)} <a href="#data">${s.goToData}</a>${saveConflict ? `<div><button class="button secondary" data-action="export">${s.btnExportLocal}</button><button class="button secondary" data-action="load-latest">${s.btnLoadLatest}</button></div>` : ''}</span></div>` : ''}
        ${loadNotices.length ? `<div class="notice amber-note">${icon('info')}<span><strong>${s.skippedTitle}</strong><br>${loadNotices.map(n => escape(loadNoticeText(n))).join('<br>')}<br>${s.skippedHint}</span><button class="icon-button" data-action="dismiss-notices" aria-label="${escape(s.closeModalAria)}">${icon('close')}</button></div>` : ''}
        ${demo ? `<div class="demo-banner"><span>${icon('info')} ${s.demoBannerText}</span><button data-action="start">${s.demoBannerAction} ${icon('arrow')}</button></div>` : ''}
        <div id="page-content"></div>
      </main>
      <footer class="main-footer"><span>GC Planner <span>·</span> ${s.footerTagline}</span></footer>
    </div>`;
}
const loadNoticeText = n => {
  const s = ui(), name = id => unitById(catalog, id)?.name ?? id;
  return n.type === 'unit' ? s.skippedUnit(n.id) : n.type === 'promotion' ? s.skippedPromotion(n.id, name(n.unitId)) : s.skippedGear(name(n.id));
};
const profileChipHtml = () => `<span>${escape(profile().name.slice(0, 1) || 'G')}</span><b>${escape(profile().name)}</b>`;
function saveStatusHtml() {
  const s = ui(), text = demo ? s.statusDemo : storageError ? s.statusUnsaved : s.statusSaved;
  return `${icon(storageError ? 'info' : 'check')}<span class="save-text">${text}</span>`;
}
const pageHtml = () => page === 'dashboard' ? dashboard() : page === 'account' ? accountPage.render() : page === 'presets' ? presetPage() : page === 'history' ? historyPage() : dataPage();
function render() {
  syncDocumentMeta();
  shell();
  $('#page-content').innerHTML = pageHtml();
}
// After an inline edit only the regions marked data-live are replaced, so the
// focused field and the phone keyboard stay where they are.
function refreshLive(hadError = !!storageError) {
  const template = document.createElement?.('template');
  if (!template?.content || hadError !== !!storageError) { render(); return; }
  template.innerHTML = pageHtml();
  const fresh = new Map([...template.content.querySelectorAll('[data-live]')].map(el => [el.dataset.live, el]));
  for (const el of document.querySelectorAll('#page-content [data-live]')) {
    const next = fresh.get(el.dataset.live);
    if (next && next.innerHTML !== el.innerHTML) el.innerHTML = next.innerHTML;
  }
  const status = $('[data-live="save-status"]'), chip = $('.profile-chip');
  if (status) status.innerHTML = saveStatusHtml();
  if (chip) chip.innerHTML = profileChipHtml();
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
  const s = ui(), p = profile(), preset = active(), a = analyze(preset, p), upgrades = sortUpgrades(a.rows, sort), list = presets(), gold = goldSummary(a.rows);
  const castleRow = a.rows.find(r => r.unitId === 'castle');
  const taRow = a.rows.find(r => r.unitId === 'town-archers');
  const allDeckRows = a.rows.filter(r => !isCoreUnit(r.unitId));
  const deckRows = allDeckRows.filter(r => isOverviewUnit(unitById(catalog, r.unitId))).sort((x, y) => rowOrderGroup(x, unitById(catalog, x.unitId)) - rowOrderGroup(y, unitById(catalog, y.unitId)) || x.priority - y.priority);
  const needs = deckRows.filter(r => r.deficit > 0).length, reached = deckRows.filter(r => ['ready', 'over'].includes(r.status)).length;
  const readiness = a.readiness === null ? '—' : Math.floor(a.readiness);
  const visible = deckRows.filter(r => filter === 'all' || (filter === 'attention' ? r.deficit > 0 : filter === 'ready' ? ['ready', 'over'].includes(r.status) : r.mode === 'none' || r.mode === 'optional'));
  return (!demo && corrupt === null && profileIsEmpty() ? `<div class="demo-banner"><span>${icon('info')} ${s.emptyProfileText}</span><button data-action="start">${s.demoBannerAction} ${icon('arrow')}</button></div>` : '') +
    (!demo && corrupt === null && !profileIsEmpty() && dataSafety.isDue() ? `<div class="notice amber-note copy-reminder">${icon('download')}<span>${s.copyReminderText}</span><div><button class="button primary" data-action="export">${s.btnExportData}</button><button class="button secondary" data-action="copy-later">${s.btnLater}</button></div></div>` : '') +
    heading(s.dashEyebrow, s.dashTitle, s.dashSub,
      `<button class="button secondary" data-action="snapshot">${icon('save')} ${s.btnSaveSnapshot}</button><button class="button primary" data-action="profile">${icon('edit')} ${s.btnUpdateProgress}</button>`) +
    `<section class="stats-grid" aria-label="${escape(s.statAria)}">
      <div class="stat-card"><div class="stat-label">${icon('flag')} ${s.statWaveLabel}</div><div class="stat-value">${fmt(p.wave)}</div><div class="stat-foot">${s.statWaveFoot} <button class="text-button" data-action="profile" aria-label="${escape(s.statWaveEditAria)}">${icon('edit')}</button></div></div>
      <div class="stat-card"><div class="stat-label">${icon('castle')} ${s.statCastleLabel}</div><div class="stat-value">${fmt(p.levels.castle)}</div><div class="stat-foot"><span>${escape(coreStatFoot(castleRow, s.coreBaseCastle))}</span><button class="text-button" data-action="level" data-id="castle" aria-label="${escape(s.statCastleEditAria)}">${icon('edit')}</button></div></div>
      <div class="stat-card"><div class="stat-label">${icon('bow')} TOWN ARCHERS</div><div class="stat-value">${fmt(p.levels['town-archers'])}</div><div class="stat-foot"><span>${escape(coreStatFoot(taRow, s.coreTownArchers))}</span><button class="text-button" data-action="level" data-id="town-archers" aria-label="${escape(s.statTaEditAria)}">${icon('edit')}</button></div></div>
      <div class="stat-card readiness-stat"><div><div class="stat-label">${s.statReadinessLabel}</div><div class="stat-value">${readiness}<small>${a.readiness === null ? '' : '%'}</small></div><div class="stat-foot">${s.statReadinessGoals(a.known, a.total)} · ${list.length ? `<label class="sr-only" for="preset-select">${s.selectPresetAria}</label><select id="preset-select" class="inline-select">${list.map(x => `<option value="${escape(x.id)}" ${x.id === preset.id ? 'selected' : ''}>${escape(x.name)}</option>`).join('')}</select>` : `<button class="text-button" data-action="new-preset">${s.btnCreatePresetInline}</button>`}</div></div><div class="ring" style="--progress:${a.readiness ?? 0}"><span>${icon('shield')}</span></div></div>
    </section>

    ${a.rows.some(r=>r.promotionMismatch || r.targetAboveCap) ? `<div class="notice amber-note">${s.mismatchWarning}</div>` : ''}
    ${preset.status === 'archived' ? `<div class="notice amber-note">${s.archivedWarning}</div>` : ''}
    ${list.length || demo ? `<div class="dashboard-grid">
      <div class="roster">
        <div class="section-heading"><div><h2>${s.yourRoster} <span class="count">${deckRows.length}</span></h2><p>${s.yourRosterSub}</p></div><div class="segmented" aria-label="${escape(s.viewAria)}"><button data-view="cards" class="${view === 'cards' ? 'selected' : ''}" aria-label="${escape(s.viewCardsAria)}" aria-pressed="${view === 'cards'}">${icon('grid')}</button><button data-view="table" class="${view === 'table' ? 'selected' : ''}" aria-label="${escape(s.viewTableAria)}" aria-pressed="${view === 'table'}">${icon('list')}</button></div></div>
        <div class="filter-tabs" aria-label="${escape(s.filterAria)}">${[['all',s.filterAll,deckRows.length],['attention',s.filterAttention,needs],['ready',s.filterReady,reached],['support',s.filterSupport,deckRows.filter(r => ['none','optional'].includes(r.mode)).length]].map(([id,name,count])=>`<button class="${filter === id ? 'selected' : ''}" data-filter="${id}" aria-pressed="${filter === id}">${name} <span>${count}</span></button>`).join('')}</div>
        ${visible.length ? view === 'cards' ? `<div class="unit-grid">${visible.map(unitCard).join('')}</div>` : tableView(visible) : `<div class="empty small">${list.length ? s.emptyCategoryUnits : s.emptyNoPresetsYet}</div>`}
        ${hint(s.hintAbout, `<p>${s.methodNoteHtml}</p>`)}
      </div>
      <aside class="insights">
        ${insightsPanel(a, upgrades, gold, preset)}
      </aside>
    </div>` : buildEmptyState()}`;
}
const targetsReached = (a, upgrades) => a.complete && !upgrades.length;
// Right after "Build from my account" everything is reached by definition; say why and what comes next.
function reachedHtml(a) {
  const s = ui(), scaling = a.rows.filter(r => r.mode === 'ratio');
  const sameAsAccount = scaling.length > 0 && scaling.every(r => r.difference === 0);
  return `<div class="empty small">${icon('check')}<strong>${s.allTargetsReachedTitle}</strong><span>${sameAsAccount ? s.targetsMatchLevels : s.allTargetsReachedSub}</span>
    <div class="empty-actions"><button class="button primary" data-action="update-wave">${icon('flag')} ${s.btnUpdateWave}</button><button class="button secondary" data-action="edit-active">${icon('sliders')} ${s.btnConfigureTargets}</button></div></div>`;
}
// The side panel answers one question: what should the gold on hand go into?
function planHtml(a, upgrades, gold) {
  if (targetsReached(a, upgrades)) return reachedHtml(a);
  const s = ui(), p = profile(), budget = p.gold ?? null;
  const total = gold.units ? `<div class="gold-total"><span>${s.goldTotalLabel}</span><strong>${gold.complete ? `${gold.estimate ? '≈ ' : ''}${fmtGold(gold.total)}` : '—'}</strong>${gold.complete ? '' : `<small>${s.goldTotalIncomplete}</small>`}</div>` : '';
  if (budget > 0 && gold.units && gold.complete) {
    const plan = planBudget(a.rows, budget, sort === 'priority' ? 'priority' : sort === 'gold' ? 'cheapest' : 'gap');
    const waves = !plan.covered && p.goldPerWave > 0 ? Math.ceil((plan.needed - budget) / p.goldPerWave) : null;
    return `<div class="plan-head"><span>${s.planTitle(fmtGold(budget))}</span><strong>${plan.covered ? s.planCovers : plan.items.length ? s.planSpend(fmtGold(plan.spent)) : ''}</strong></div>
      ${plan.items.length ? `<ol class="upgrade-list plan-list">${plan.items.map((item, i) => `<li><span class="rank">${i + 1}</span><div class="upgrade-body"><div><strong>${escape(item.name)}</strong><span class="deficit">+${fmt(item.levels)}</span></div><small>${fmt(item.from)} <span>→</span> ${fmt(item.to)} <span>·</span> ${escape(s.goldCostShort(fmtGold(item.cost)))} <span>·</span> ${item.reachesTarget ? `<b class="ready">${s.planReaches}</b>` : escape(s.planRemaining(fmt(item.target - item.to)))}</small></div></li>`).join('')}</ol>` : `<div class="empty small">${icon(plan.needed ? 'coins' : 'check')}<strong>${plan.needed ? s.planTooSmallTitle : s.allTargetsReachedTitle}</strong><span>${plan.needed ? s.planTooSmallSub : s.planNothingSub}</span></div>`}
      ${plan.items.length && plan.left > 0 ? `<div class="gold-total"><span>${s.planLeft}</span><strong>${fmtGold(plan.left)}</strong></div>` : ''}
      ${plan.covered ? '' : `<div class="gold-total"><span>${s.goldTotalLabel}</span><strong>${gold.estimate ? '≈ ' : ''}${fmtGold(plan.needed)}</strong>${waves === null ? '' : `<small>${s.planWaves(fmt(waves))}</small>`}</div>`}`;
  }
  return `${budget > 0 && gold.units && !gold.complete ? `<div class="notice amber-note">${s.planNeedsLevels}</div>` : ''}${total}
    ${upgrades.length ? `<ol class="upgrade-list">${upgrades.slice(0, 5).map((r, i) => `<li><span class="rank">${i + 1}</span><div class="upgrade-body"><div><strong>${escape(r.name)}</strong><span class="deficit">+${fmt(r.deficit)}</span></div><small>${fmt(r.current)} <span>→</span> ${fmt(r.target)} <span>·</span> ${s.toTargetPct(Math.round((1 - r.progress) * 100))}${r.goldCost === null ? '' : ` <span>·</span> ${escape(s.goldCostShort(goldLabel(r)))}`}</small><div class="progress ${r.status}"><span style="width:${Math.min(100, r.progress * 100)}%"></span></div></div></li>`).join('')}</ol>` : `<div class="empty small">${icon('edit')}<strong>${s.addYourLevelsTitle}</strong><span>${s.addYourLevelsSub}</span></div>`}`;
}
function insightsPanel(a, upgrades, gold, preset) {
  const s = ui(), p = profile();
  const sorts = [['relative', s.sortRelative], ['priority', s.sortPriority], ['gold', s.sortGold]];
  return `<section class="panel upgrades-panel"><div class="panel-title"><span class="accent-icon">${icon('up')}</span><h2>${s.upgradesTitle}</h2></div><p class="muted">${s.upgradesSub}</p>
      <div class="budget-fields"><label>${s.goldHave}<input data-account="gold" inputmode="decimal" autocomplete="off" value="${escape(formatGold(p.gold ?? null))}" placeholder="${escape(s.goldPlaceholder)}"></label>
        <label>${s.sortLabel}<select id="sort-select">${sorts.map(([id, name]) => `<option value="${id}" ${sort === id ? 'selected' : ''}>${name}</option>`).join('')}</select></label></div>
      <div data-live="plan">${planHtml(a, upgrades, gold)}</div>
      <details class="hint" ${p.goldPerWave ? 'open' : ''}><summary>${icon('info')}<span>${s.goldPerWaveSummary}</span></summary><div class="hint-body"><label>${s.goldPerWave}<input data-account="goldPerWave" inputmode="decimal" autocomplete="off" value="${escape(formatGold(p.goldPerWave ?? null))}" placeholder="${escape(s.goldPlaceholder)}"></label><p>${s.goldPerWaveHint}</p></div></details>
      ${targetsReached(a, upgrades) ? '' : `<button class="button full secondary" data-action="edit-active">${icon('sliders')} ${s.btnConfigureTargets} ${icon('arrow')}</button>`}
    </section>
    <div class="source-strip">${icon('book')}<div><strong>${s.sourceStripTitle}</strong><span>${sourceLinks(preset) || s.customUserPreset}</span></div></div>`;
}
function buildEmptyState() {
  const s = ui(), recorded = Object.values(profile().levels).some(level => level > 0);
  return `<section class="panel empty build-empty"><div class="empty-symbol">${icon('target')}</div><h2>${s.noBuildTitle}</h2><p>${recorded ? s.noBuildSub : s.noBuildSubEmpty}</p>
    <div class="empty-actions">${recorded ? `<button class="button primary" data-action="build-from-account">${icon('spark')} ${s.btnBuildFromAccount}</button>` : `<button class="button primary" data-action="profile">${icon('user')} ${s.btnFillAccount}</button>`}<button class="button secondary" data-action="new-preset">${icon('plus')} ${s.btnBuildManually}</button></div></section>`;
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
      <div class="unit-bottom"><span class="${r.status}">${r.deficit === null ? s.enterWaveAndLevel : r.deficit > 0 ? s.deficitToTarget(fmt(r.deficit)) : r.difference > 0 ? s.aboveTargetBy(fmt(r.difference)) : s.targetReachedText}</span><span>${r.mode === 'ratio' ? `× ${ratio(r.value)}` : s.modeFixedShort}</span></div>${r.goldCost > 0 ? `<div class="unit-gold">${escape(s.goldCostShort(goldLabel(r)))}</div>` : ''}`}
    ${supportsEquipment(u) && equipmentCount(r.unitId) ? equipmentSummary(u, profile(), { escape, icon }) : ''}
  </article>`;
}
const equipmentCount = id => ['weapon', 'accessory'].filter(slot => profile().equipment?.[id]?.[slot]).length + (profile().orbs?.assignments?.[id] ? 1 : 0);
function tableView(rows) {
  const s = ui();
  return `<div class="table-wrap"><table><thead><tr><th>${s.tableUnit}</th><th>${s.tableCurrent}</th><th>${s.tableTarget}</th><th>${s.tableRatioNow}</th><th>${s.tableDiff}</th><th>${s.tableGold}</th><th>${s.tableStatus}</th></tr></thead><tbody>${rows.map(r => { const u = unitById(catalog, r.unitId); return `<tr><th>${supportsLevel(u) ? `<button class="text-button" data-action="level" data-id="${escape(r.unitId)}">${escape(r.name)}</button>` : escape(r.name)}</th><td>${fmtLevel(r.current, u)}</td><td>${fmtLevel(r.target, u)}</td><td>${ratio(r.actualRatio)}</td><td>${signed(r.difference)}</td><td>${r.goldCost === null ? '—' : goldLabel(r)}</td><td><span class="badge ${r.status}">${!supportsLevel(u) ? s.badgeNoUpgrades : s.statusLabels[r.status]}</span></td></tr>`; }).join('')}</tbody></table></div>`;
}
function presetPage() {
  if (draft) return editorPage();
  const s = ui(), list = presets();
  return heading(s.presetsEyebrow, s.presetsTitle, s.presetsSub,
    `<label class="button secondary file-button">${icon('upload')} ${s.btnImportBuild}<input type="file" id="build-import" accept=".json,application/json"></label><button class="button secondary" data-action="build-from-account">${icon('spark')} ${s.btnBuildFromAccount}</button><button class="button primary" data-action="new-preset">${icon('plus')} ${s.btnNewPreset}</button>`) +
    (list.length ? `<div class="preset-grid">${list.map(p => `<article class="panel preset-card"><div class="preset-symbol ${p.status === 'archived' ? 'amber' : ''}">${icon(p.id.includes('lightning') ? 'bolt' : 'sliders')}</div><div class="preset-meta"><span class="badge ${p.status === 'archived' ? 'close' : p.status === 'custom' ? 'over' : 'ready'}">${p.status === 'archived' ? s.badgeArchived : p.status === 'custom' ? s.badgeCustom : s.badgeCommunity}</span><span>v${escape(p.version)}</span></div><h2>${escape(p.name)}</h2><p>${escape(p.description)}</p><div class="preset-info">${s.unitsInRoster((Object.values(p.variants)[0]?.filter(e => !isCoreUnit(e.unitId)).length) ?? 0)} <span>·</span> ${escape(p.updated)}</div><div class="preset-source">${sourceLinks(p)}</div><details><summary>${s.versionHistory}</summary><ul>${p.changelog.map(c => `<li>${escape(c)}</li>`).join('')}</ul></details><div class="preset-actions"><button class="button ${p.id === state.activePreset ? 'secondary' : 'primary'}" data-action="use-preset" data-id="${escape(p.id)}">${p.id === state.activePreset ? icon('check') + ' ' + s.btnSelected : s.btnUsePreset}</button><button class="button secondary" data-action="clone-preset" data-id="${escape(p.id)}">${icon('copy')} ${s.btnClone}</button><button class="icon-button" data-action="share-preset" data-id="${escape(p.id)}" aria-label="${escape(s.sharePresetAria(p.name))}" title="${escape(s.sharePresetAria(p.name))}">${icon('link')}</button>${p.status === 'custom' ? `<button class="icon-button" data-action="edit-preset" data-id="${escape(p.id)}" aria-label="${escape(s.editPresetAria(p.name))}">${icon('edit')}</button><button class="icon-button" data-action="delete-preset" data-id="${escape(p.id)}" aria-label="${escape(s.deletePresetAria(p.name))}">${icon('trash')}</button>` : ''}</div></article>`).join('')}</div>` :
    `<div class="empty panel"><div class="empty-symbol">${icon('sliders')}</div><h2>${s.emptyPresetsTitle}</h2><p>${s.emptyPresetsSub}</p><button class="button primary" data-action="new-preset">${icon('plus')} ${s.btnNewPreset}</button></div>`);
}
function ratioLevelField(r) {
  if (r.mode !== 'ratio') return '';
  const s = ui(), wave = profile().wave;
  if (!(wave > 0)) return `<div class="no-promotion">${s.ratioNeedsWave}</div>`;
  return `<label>${s.fieldLevelAtWave(fmt(wave))}<input data-ratio-level type="number" inputmode="numeric" min="1" step="1" value="${r.value > 0 ? ratioTarget(wave, r.value) : ''}"></label>`;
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
        <label>${r.mode==='ratio'?s.fieldRatio:r.mode==='fixed'?s.fieldLevel:s.fieldNumericTarget}<input data-field="value" type="number" value="${r.value ?? ''}" min="${r.mode==='ratio'?'0.000001':'1'}" max="${r.mode==='ratio'?'100':levelLimit(unitById(catalog,r.unitId))}" step="${r.mode==='ratio'?'any':'1'}" ${['none','optional'].includes(r.mode)?'disabled':'required'}></label>
        ${ratioLevelField(r)}
        <label class="entry-note">${s.fieldNotes}<textarea data-field="notes" maxlength="2000" rows="2">${escape(r.notes)}</textarea></label>
      </div></fieldset>`).join('')}</div>
      <div class="section-heading"><h2>${s.deckCompositionHeading}</h2><span class="muted">${s.deckCompositionSub}</span></div>
      ${slotSummary(rows)}${hint(s.hintSlots, `<p>${s.rosterCoverageSub}</p>`)}
      <div class="filter-tabs category-tabs" aria-label="${escape(s.presetCategoriesAria)}">
        <button type="button" data-editor-category="all" class="${editorCategory === 'all' ? 'selected' : ''}">${s.filterAll} <span>${deckRows.length}</span></button>
        ${editableCategories.filter(c => c.id !== 'unclassified' || deckRows.some(x => x.kind === 'unclassified')).map(c => {
          const used = deckRows.filter(x => x.kind === c.id).length;
          return `<button type="button" data-editor-category="${escape(c.id)}" class="${editorCategory === c.id ? 'selected' : ''}">${escape(c.name)} <span>${used}${c.slotLimit === null ? '' : `/${c.slotLimit}`}</span></button>`;
        }).join('')}
      </div>
      <div class="editor-toolbar"><p>${s.editorDragHint}</p><div><button type="button" class="button secondary" data-action="add-entry">${icon('plus')} ${activeCat ? s.btnAddInCategory(escape(activeCat.name)) : s.btnAddUnit}</button></div></div>
      <div class="editor-rows">${visibleRows.map(({r,i,kind},n) => { const u = unitById(catalog,r.unitId); return `<fieldset class="editor-row" data-index="${i}" draggable="true"><legend class="sr-only">${escape(r.name)}</legend><div class="editor-row-top"><span class="row-number">⋮⋮ <b>${i+1}</b></span><strong>${escape(r.name)}</strong><div class="row-controls"><button type="button" class="icon-button" data-action="move-up" data-index="${i}" data-target="${visibleRows[n-1]?.i ?? ''}" aria-label="${escape(s.moveUpAria(r.name))}" ${n===0?'disabled':''}>↑</button><button type="button" class="icon-button" data-action="move-down" data-index="${i}" data-target="${visibleRows[n+1]?.i ?? ''}" aria-label="${escape(s.moveDownAria(r.name))}" ${n===visibleRows.length-1?'disabled':''}>↓</button><button type="button" class="icon-button" data-action="remove-entry" data-index="${i}" aria-label="${escape(s.removeUnitAria(r.name))}">${icon('trash')}</button></div></div><div class="entry-fields">
        <label>${s.fieldBaseUnit}<select data-field="unitId">${options(units.filter(x=>!isCoreUnit(x.id)&&(editorCategory==='all'||x.kind===kind)&&(x.id===r.unitId || !rows.some(e=>e.unitId===x.id))),r.unitId)}</select></label>
        ${roleControl(r.unitId,r.roleId,'data-field="roleId"',s.fieldRole)}
        ${promotionControl(r.unitId,r.promotionId,'data-field="promotionId"',s.fieldRecPromotion)}
        ${!supportsPromotion(u)?`<div class="no-promotion">${s.noPromotionsConfigured}</div>`:''}
        ${!supportsLevel(u) ? `<div class="no-promotion">${s.levelNotUpgradable}</div>` : isFixedCapOnlyUnit(u) ? `<label>${s.fieldLevel}${levelCapLabel(u)}<input data-field="value" type="number" value="${r.value ?? ''}" min="${minLevel(u) || 1}" max="${levelLimit(u)}" step="1" placeholder="${escape(s.noTargetPlaceholder)}"></label>` : `<label>${s.fieldTargetMode}<select data-field="mode">${options(catalog.targetModes,r.mode)}</select></label>
        <label>${r.mode==='ratio'?s.fieldRatio:r.mode==='fixed'?`${s.fieldLevel}${levelCapLabel(u)}`:s.fieldNumericTarget}<input data-field="value" type="number" value="${r.value ?? ''}" min="${r.mode==='ratio'?'0.000001':minLevel(u)||1}" max="${r.mode==='ratio'?'100':levelLimit(u)}" step="${r.mode==='ratio'?'any':'1'}" ${['none','optional'].includes(r.mode)?'disabled':'required'}></label>`}
        ${ratioLevelField(r)}
        <label class="entry-note">${s.fieldNotes}<textarea data-field="notes" maxlength="2000" rows="2">${escape(r.notes)}</textarea></label>
      </div></fieldset>`; }).join('')}</div>
      ${!visibleRows.length ? `<div class="empty">${deckRows.length ? s.emptyEditorCategory(escape(activeCat?.name ?? '')) : s.emptyEditorAll}</div>` : ''}
    </form>${hint(s.hintAbout, `<p>${s.editorFooterNote}</p>`)}`;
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
  const nameOf=id=>unitById(catalog,id)?.name ?? id;
  return heading(s.historyEyebrow, s.historyTitle, s.historySub(snaps.length),
    `<button class="button primary" data-action="snapshot">${icon('plus')} ${s.btnSaveSnapshot}</button>`) +
    `<section class="panel chart-panel"><div class="section-heading"><h2>${s.chartHeading}</h2><span class="mini-tag">${s.chartTag}</span></div>${waveChart(snaps)}</section>
    ${snaps.length > 1 ? `<section class="panel comparison"><div class="section-heading"><h2>${s.compareHeading}</h2><span class="muted">${s.compareSub}</span></div><div class="compare-selectors">${[['compare-a',s.compareFrom,a],['compare-b',s.compareTo,b]].map(([id,label,sel])=>`<label>${label}<select id="${id}">${snaps.map(sn=>`<option value="${escape(sn.id)}" ${sn.id===sel.id?'selected':''}>${escape(sn.label)} · ${fmt(sn.profile.wave)} wave · ${date(sn.createdAt)}</option>`).join('')}</select></label>`).join('')}</div>
    ${c.days<=0 ? `<div class="notice amber-note">${s.compareOrderNotice}</div>` : `<div class="comparison-stats"><div><span>${s.statWavesCleared}</span><strong>${signed(c.waveDelta)}</strong><small>${fmt(a.profile.wave)} → ${fmt(b.profile.wave)}</small></div><div><span>${s.statWavesPerDay}</span><strong>${fmt(c.wavesPerDay)}</strong><small>${s.statOverDays(ratio(c.days))}</small></div><div><span>${s.statPresetReadiness}</span><strong>${[a,b].map(sn=>{const r=analyze(active(),sn.profile).readiness;return r===null?'—':`${Math.floor(r)}%`;}).join(' → ')}</strong><small>${s.statPresetReadinessSub}</small></div></div>
    <div class="table-wrap"><table><thead><tr><th>${s.tableUnit}</th><th>${s.compareFrom}</th><th>${s.compareTo}</th><th>${s.tableIncrement}</th><th>${s.tableLevelsPerDay}</th><th>${s.tableRatioFromTo}</th></tr></thead><tbody>${c.units.map(u=>`<tr><th>${escape(nameOf(u.id))}</th><td>${fmt(u.from)}</td><td>${fmt(u.to)}</td><td class="${u.delta>0?'accent-text':''}">${signed(u.delta)}</td><td>${u.delta===null?'—':fmt(u.delta/c.days)}</td><td>${ratio(u.ratioFrom)} → ${ratio(u.ratioTo)}</td></tr>`).join('')}</tbody></table></div>`}</section>` : `<div class="notice">${s.needSecondSnapshotNotice}</div>`}
    <section class="panel"><h2>${s.savedSnapshotsHeading}</h2><div class="snapshot-list">${[...snaps].reverse().map(sn=>`<div><span class="snapshot-icon">${icon('clock')}</span><div><strong>${escape(sn.label)}${sn.auto ? ` <span class="mini-tag">${s.autoTag}</span>` : ''}</strong><small>${date(sn.createdAt)} · ${escape(sn.preset.name)} v${escape(sn.preset.version)}</small></div><b>${fmt(sn.profile.wave)} <small>wave</small></b><button class="icon-button" data-action="delete-snapshot" data-id="${escape(sn.id)}" aria-label="${escape(s.deleteSnapshotAria(sn.label))}">${icon('trash')}</button></div>`).join('')}</div></section>`;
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
// The copy made before the data was last replaced; most players never have one.
const previousSave = () => { try { return localStorage.getItem(KEY+':backup-before-change'); } catch { return null; } };
function dataPage() {
  const s = ui();
  return heading(s.dataEyebrow, s.dataTitle, s.dataSub) +
    `<div class="data-grid"><section class="panel"><span class="accent-icon">${icon('download')}</span><h2>${s.backupHeading}</h2><p>${s.backupBody}</p><button class="button primary" data-action="export">${icon('download')} ${s.btnExportData}</button><small class="block muted">${s.lastSavedPrefix} ${state.updatedAt ? date(state.updatedAt) : s.notSavedYet}</small></section>
    <section class="panel"><span class="accent-icon">${icon('upload')}</span><h2>${s.restoreHeading}</h2><p>${s.restoreBody}</p><label class="button secondary file-button">${icon('upload')} ${s.btnChooseJson}<input type="file" id="import-file" accept=".json,application/json"></label><small class="block muted">${s.restoreHint}</small></section></div>
    ${corrupt !== null ? `<section class="panel"><h2>${s.corruptHeading}</h2><p>${s.corruptBody}</p><button class="button secondary" data-action="export-corrupt">${s.btnDownloadOriginal}</button><button class="button secondary" data-action="clear-corrupt">${s.btnStartFreshSave}</button></section>` : ''}
    ${previousSave() ? `<section class="panel"><h2>${s.previousBackupHeading}</h2><p>${s.previousBackupBody}</p><button class="button secondary" data-action="restore-previous">${s.btnRestorePrevious}</button></section>` : ''}`;
}
function showDialog(title, body, wide = false) {
  const modal=$('#modal'); modal.classList.toggle('wide-dialog',!!wide); modal.classList.toggle('xl-dialog',wide==='xl'); dialogTitle = title;
  modal.innerHTML=`<div class="dialog-heading"><h2>${escape(title)}</h2><button class="icon-button" data-action="close-modal" aria-label="${escape(ui().closeModalAria)}">${icon('close')}</button></div>${body}`;
  if (!modal.open) modal.showModal();
}
// Esc closes the dialog natively, without closeDialog(), so both paths end up here.
function dialogClosed() { hideWizard(); picker.close(); equipmentEditor.discard(); pendingBuild = null; }
function closeDialog() { dialogClosed(); $('#modal').close(); }
// The equipment editor is redrawn in place; the dialog keeps its scroll position.
function showEquipment() {
  const modal=$('#modal'), top=modal.open?modal.scrollTop:0;
  showDialog(equipmentEditor.title(), equipmentEditor.render(), 'xl');
  if(top)modal.scrollTop=top;
}
// Closing the equipment dialog asks before throwing away unsaved gear.
const confirmCloseEquipment = () => !equipmentEditor.isOpen() || !equipmentEditor.hasChanges() || confirm(equipmentText().leave);
// ---- First run: profile -> owned units -> levels -> targets. Saved once, at the end. ----
const wizardUnits = () => units.filter(u => u.enabled && isTrackable(u));
function startDialog() {
  // Without a build of the player's own the wizard also asks where targets come from.
  const build = presets().find(p => p.id === state.activePreset);
  const known = new Set([...ownedUnitIds(state.profile, catalog), ...(build ? entriesFor(build).entries.map(e => e.unitId) : [])]);
  onboarding.open(state.profile, { units: wizardUnits().filter(u => known.has(u.id)).map(u => u.id), hasBuild: !!build });
  showWizard();
}
// What is on screen stays in the wizard's draft, finished or not.
function keepWizardInput() {
  if (!onboarding.isOpen()) return;
  if (onboarding.step() === 'units') { if (picker.isOpen()) onboarding.keepUnits(picker.selected()); return; }
  const form = $('#wizard-form');
  if (form) onboarding.keepForm(new FormData(form));
}
function hideWizard() { keepWizardInput(); onboarding.hide(); }
// A build can be saved before the account is filled in, e.g. by a newcomer who opened a shared link.
const profileIsEmpty = () => state.profile.wave === null && !Object.values(state.profile.levels).some(level => level !== null);
function showWizard() {
  const s = ui();
  if (onboarding.step() === 'units') {
    showDialog(onboarding.title(), picker.open({ units: wizardUnits(), initial: onboarding.data().units, header: onboarding.progress(),
      hint: s.pickerAccountHint, confirmLabel: s.btnNext, secondary: { action: 'wizard-back', label: s.btnBack },
      onConfirm: async ids => { onboarding.setUnits(ids); picker.close(); showWizard(); } }), true);
    return;
  }
  picker.close();
  showDialog(onboarding.title(), onboarding.body(), true);
}
async function finishOnboarding() {
  const s = ui(), wizard = onboarding.data(), candidate = clone(state), p = candidate.profile;
  p.name = wizard.name; p.wave = wizard.wave;
  for (const { id } of wizardUnits()) if (!wizard.units.includes(id)) { delete p.levels[id]; delete p.promotions[id]; }
  for (const id of wizard.units) if (!Object.hasOwn(p.levels, id)) p.levels[id] = null;
  for (const [id, level] of Object.entries(wizard.levels)) if (wizard.units.includes(id) || level !== null && isCoreUnit(id)) p.levels[id] = level;
  validateProfile(p, catalog);
  let preset = null;
  const goal = wizard.hasBuild ? null : wizard.goal; // a build is already there: nothing to add
  if (goal === 'account') preset = buildFromAccount(p, catalog, { id: `custom-${createId()}`, name: s.accountBuildName, today: today() }).preset;
  if (goal === 'import') preset = importBuild(wizard.imported, catalog, { id: `custom-${createId()}`, today: today() });
  if (preset) {
    if (candidate.customPresets.length >= 100) throw new Error(s.errMaxPresets);
    candidate.customPresets.push(preset); candidate.activePreset = preset.id;
  }
  recordAutoSnapshot(candidate, { preset: preset ?? active(), label: s.autoSnapshotLabel(fmt(p.wave)), id: createId() });
  demo = false;
  const saved = await persist(candidate);
  if (saved) dataSafety.created();
  onboarding.finish(); closeDialog(); go(preset || wizard.hasBuild ? 'dashboard' : 'account');
  toast(saved ? s.toastProfileCreated : s.toastSavedMemory);
}
// ---- Sharing: a build arrives as a file or a link and is always confirmed before it is added. ----
function offerBuild(data) {
  const s = ui();
  const preset = importBuild(data, catalog, { id: `custom-${createId()}`, today: today() });
  hideWizard(); // a link pasted while the wizard is open replaces it on screen
  const count = preset.variants.general.filter(e => !isCoreUnit(e.unitId)).length;
  showDialog(s.importBuildTitle, `<p>${s.importBuildMeta(escape(preset.name), count)}</p>${preset.description ? `<p class="muted">${escape(preset.description)}</p>` : ''}<p class="muted">${s.importBuildHint}</p><div class="dialog-actions"><button class="button secondary" data-action="close-modal">${s.btnCancel}</button><button class="button primary" data-action="import-build-confirm">${icon('check')} ${s.btnAddBuild}</button></div>`);
  pendingBuild = preset;
}
function handleBuildLink() {
  const hash = location.hash.slice(1);
  if (!hash.startsWith(BUILD_LINK_PREFIX)) return false;
  location.hash = page;
  try { offerBuild(decodeBuildLink(hash)); } catch (err) { toast(err.message); }
  return true;
}
async function readJsonFile(file, maxBytes = 1024 * 1024) {
  if (file.size > maxBytes) throw new Error(ui().errBuildFileTooLarge);
  try { return JSON.parse(await file.text()); } catch { throw new Error(ui().errBuildFileInvalid); }
}
function accountDelta() {
  if (demo) return null;
  const s = ui(), delta = progressSince(state.snapshots, state.profile);
  if (!delta) return null;
  const rows = new Map(analyze(active(), state.profile).rows.map(r => [r.unitId, r]));
  const items = delta.units.sort((a, b) => b.delta - a.delta).slice(0, 10).map(u => {
    const row = rows.get(u.id);
    return { name: unitById(catalog, u.id)?.name ?? u.id, delta: u.delta, reached: u.delta > 0 && row?.deficit === 0 && u.from < row.target };
  });
  if (delta.wave !== null) items.unshift({ name: s.waveWord, delta: delta.wave, reached: false });
  return { since: date(delta.since), items };
}
const touchHistory = () => recordAutoSnapshot(state, { preset: active(), label: ui().autoSnapshotLabel(fmt(state.profile.wave)), id: createId() });
// ---- Account: inline edits are validated, kept in memory and written in the background. ----
async function commitProfile(next, { full = false } = {}) {
  const hadError = !!storageError;
  state.profile = next;
  touchHistory();
  await persistQuiet();
  if (full) render(); else refreshLive(hadError);
}
async function accountChange(el) {
  const s = ui(), field = el.dataset.account, id = el.dataset.id;
  if (demo) { render(); return startDialog(); }
  const next = clone(state.profile);
  try {
    if (field === 'name') { next.name = String(el.value).trim(); if (!next.name) throw new Error(s.errProfileName); }
    else if (field === 'wave') next.wave = numberValue(el.value, { nullable: true, min: 1 });
    else if (field === 'level') {
      const u = unitById(catalog, id);
      if (!supportsLevel(u)) return;
      next.levels[id] = numberValue(el.value, { nullable: true, min: minLevel(u), max: levelLimit(u) });
    } else if (field === 'promotion') { if (el.value) next.promotions[id] = el.value; else delete next.promotions[id]; }
    else if (field === 'gold' || field === 'goldPerWave') {
      const gold = parseGold(el.value);
      if (Number.isNaN(gold)) throw new Error(s.errGold);
      next[field] = gold; el.value = formatGold(gold);
    } else return;
    validateProfile(next, catalog);
  } catch (err) {
    const saved = field === 'name' ? state.profile.name : field === 'wave' ? state.profile.wave : field === 'level' ? state.profile.levels[id] : ['gold', 'goldPerWave'].includes(field) ? formatGold(state.profile[field] ?? null) : state.profile.promotions[id];
    el.value = saved ?? '';
    toast(err.message); return;
  }
  await commitProfile(next);
}
async function addToAccount(ids) {
  const next = clone(state.profile);
  for (const id of ids) if (isTrackable(unitById(catalog, id)) && !Object.hasOwn(next.levels, id)) next.levels[id] = null;
  validateProfile(next, catalog);
  await commitProfile(next, { full: true });
}
function openPicker(title, options) { showDialog(title, picker.open(options), true); }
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
      if(isFixedCapOnlyUnit(u)) r.value=supportsLevel(u)?fixedGoal(u,profile()):null;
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
  if(copy){draft.id=`custom-${createId()}`;draft.name=`${p.name} · ${s.copySuffix}`;draft.status='custom';draft.version='1.0.0';draft.changelog=[s.copyChangelog(p.name, p.version)];}
  page='presets'; location.hash='presets'; render();
}
function download(content, name) {
  const url=URL.createObjectURL(new Blob([content],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
// Shows what a copy holds and replaces the current data only after a confirmation.
// The current save becomes the previous one, so a restore can itself be undone.
function showRestore(raw, title = ui().restoreDialogTitle, button = ui().btnRestore) {
  const s=ui(),{state:restored,notices}=prepareState(parseBackup(raw),catalog,builtins);
  const undoable=corrupt===null&&!demo&&!storageError;
  const skipped=notices.length?`<div class="notice amber-note"><span><strong>${s.skippedTitle}</strong><br>${notices.map(n=>escape(loadNoticeText(n))).join('<br>')}</span></div>`:'';
  showDialog(title,`<p>${s.restoreDialogMeta(escape(restored.profile.name), fmt(restored.profile.wave), restored.snapshots.length, restored.customPresets.length, restored.updatedAt ? date(restored.updatedAt) : '—')}</p>${skipped}<p class="muted">${undoable?s.restoreUndoHint:s.restoreDialogHint}</p><div class="dialog-actions">${undoable?`<button class="button secondary" data-action="close-modal">${s.btnCancel}</button>`:`<button class="button secondary" data-action="export">${s.btnSaveCurrentCopy}</button>`}<button class="button primary" id="confirm-import">${button}</button></div>`);
  $('#confirm-import').onclick=async()=>{
    if(saveInProgress)return;
    backupPending=true;state=clone(restored);loadNotices=[];equipmentEditor.discard();demo=false;draft=null;
    const saved=await persist(state,{allowRecovery:true});if(saved){corrupt=null;dataSafety.watch();}
    $('#modal').close();render();toast(saved?s.toastRestored:s.toastRestoredNoStorage);
  };
}
function exportState() {
  if(saveConflict && (draft || equipmentEditor.hasChanges() || document.querySelector('#modal form')))
    throw new Error(ui().finishEditsBeforeExport);
  download(serializeBackup(state),`gc-planner-${today()}.json`);
  if(demo||corrupt!==null)return;
  dataSafety.copied();
  if(page==='dashboard')render();
}
async function action(name, button) {
  const s = ui(), id=button?.dataset.id;
  if(saveInProgress)throw new Error(s.toastSaveInProgress);
  if (name === 'open-equipment') {
    if (demo) return startDialog();
    if (equipmentEditor.open(id)) showEquipment();
    return;
  }
  if (name === 'equipment-discard') { if (confirmCloseEquipment()) closeDialog(); return; }
  if (name.startsWith('equipment-')) {
    if (demo) return startDialog();
    if (equipmentEditor.action(name, button)) showEquipment();
    return;
  }
  if(name==='export-previous'){const raw=previousSave();if(raw)download(raw,'gc-planner-before-change.json');return;}
  if(name==='restore-previous'){
    const raw=previousSave();if(!raw)return;
    try{showRestore(raw,s.restorePreviousTitle,s.btnRestorePrevious);}
    // An old or damaged copy cannot be opened here, but it must stay reachable.
    catch(err){showDialog(s.previousBackupHeading,`<p>${escape(err instanceof SyntaxError?s.previousDamaged:err.message)}</p><p class="muted">${s.previousUnreadable}</p><div class="dialog-actions"><button class="button secondary" data-action="export-previous">${s.btnDownloadOriginal}</button></div>`);}
    return;
  }
  if(name==='load-latest') {
    if(!confirm(s.confirmLoadLatest)) return;
    const raw=saveStore.current();
    if(raw===null){state=initialState();backupPending=false;loadNotices=[];}
    else adoptSave(raw);
    saveStore.accept(raw);
    corrupt=null;storageError='';saveConflict=false;demo=raw===null;draft=null;equipmentEditor.discard();
    $('#modal').close();render();return;
  }
  if(name==='dismiss-notices'){loadNotices=[];render();return;}
  if(name==='close-modal') {if(confirmCloseEquipment())closeDialog();return;}
  if(name==='start') return startDialog();
  if(name==='wizard-back') {keepWizardInput();onboarding.back();showWizard();return;}
  if(name==='profile') return go('account');
  if(name==='update-wave') {go('account');const field=$('[data-account="wave"]');field?.focus();field?.select();return;}
  if(name==='build-from-account') {
    if(demo) return startDialog();
    if(state.customPresets.length>=100)throw new Error(s.errMaxPresets);
    const {preset,skipped}=buildFromAccount(state.profile,catalog,{id:`custom-${createId()}`,name:s.accountBuildName,today:today()});
    state.customPresets.push(preset);state.activePreset=preset.id;draft=null;
    const saved=await persist();go('dashboard');
    toast(!saved?s.toastPresetInMemory:skipped.length?s.toastBuildSkipped(skipped.length):s.toastBuildFromAccount);return;
  }
  if(name==='import-build-confirm') {
    if(!pendingBuild)return;
    if(state.customPresets.length>=100)throw new Error(s.errMaxPresets);
    const newcomer=demo;
    state.customPresets.push(pendingBuild);state.activePreset=pendingBuild.id;demo=false;
    const saved=await persist();closeDialog();
    if(draft)render();else{go('dashboard');if(newcomer)startDialog();}
    toast(saved?s.toastPresetSaved:s.toastPresetInMemory);return;
  }
  if(name==='share-preset') {
    const p=presets().find(p=>p.id===id);if(!p)return;
    const link=`${location.origin??''}${location.pathname??''}#${encodeBuildLink(p)}`;
    showDialog(s.shareTitle(p.name),`<p class="muted">${s.shareBody}</p><label>${s.shareLinkLabel}<input id="share-link" readonly value="${escape(link)}"></label><div class="dialog-actions"><button class="button secondary" data-action="share-download" data-id="${escape(p.id)}">${icon('download')} ${s.btnDownloadBuild}</button><button class="button primary" data-action="share-copy">${icon('copy')} ${s.btnCopyLink}</button></div>`);return;
  }
  if(name==='share-download') {
    const p=presets().find(p=>p.id===id);if(!p)return;
    download(JSON.stringify(exportBuild(p),null,2),`gc-build-${p.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'export'}.json`);return;
  }
  if(name==='share-copy') {
    const input=$('#share-link');if(!input)return;
    try{await navigator.clipboard.writeText(input.value);toast(s.toastLinkCopied);}
    catch{input.select?.();toast(s.toastLinkSelect);}
    return;
  }
  if(name==='picker-confirm'||name==='picker-skip') {
    const config=picker.config();if(!config)return;
    await config.onConfirm(name==='picker-skip'?[]:picker.selected());return;
  }
  if(name==='account-add') {
    if(demo) return startDialog();
    const owned=ownedUnitIds(state.profile,catalog);
    openPicker(s.pickerAccountTitle,{units:units.filter(u=>u.enabled&&isTrackable(u)&&!owned.includes(u.id)),hint:s.pickerAccountHint,confirmLabel:s.btnAdd,
      onConfirm:async ids=>{closeDialog();if(ids.length)await addToAccount(ids);}});return;
  }
  if(name==='account-add-build') {
    if(demo) return startDialog();
    const owned=ownedUnitIds(state.profile,catalog);
    await addToAccount(entriesFor(active()).entries.map(e=>e.unitId).filter(unitId=>!owned.includes(unitId)));return;
  }
  if(name==='account-remove') {
    if(demo) return startDialog();
    const u=unitById(catalog,id);if(!u||!confirm(s.confirmRemoveUnit(u.name)))return;
    const next=clone(state.profile);delete next.levels[id];delete next.promotions[id];
    validateProfile(next,catalog);await commitProfile(next,{full:true});return;
  }
  if(name==='account-step') {
    if(demo) return startDialog();
    const u=unitById(catalog,id);if(!supportsLevel(u))return;
    const value=Math.min(levelLimit(u),Math.max(minLevel(u),(state.profile.levels[id]??0)+Number(button.dataset.step)));
    const next=clone(state.profile);next.levels[id]=value;validateProfile(next,catalog);
    const input=document.querySelector(`[data-account="level"][data-id="${id}"]`);if(input)input.value=value;
    await commitProfile(next);return;
  }
  if(name==='level') {
    const u=unitById(catalog,id);
    if(!supportsLevel(u)) return;
    const e=entriesFor(active()).entries.find(e=>e.unitId===id) ?? { unitId: id, name: u?.name ?? id, notes: u?.notes ?? '' };
    if(demo) return startDialog();
    showDialog(e.name,`<form id="level-form" data-id="${escape(id)}"><label>${s.levelDialogField}${levelCapLabel(u)}<input name="level" type="number" min="${minLevel(u)}" max="${levelLimit(u)}" step="1" value="${state.profile.levels[id]??''}" placeholder="${escape(s.placeholderNoData)}" autofocus></label>${promotionControl(id,state.profile.promotions[id],'name="promotion"',s.fieldActualPromotion)}<p class="muted">${escape(e.notes || u?.notes || '')}</p><p class="form-error" role="alert"></p><div class="dialog-actions"><button class="button primary">${s.btnSave}</button></div></form>`);return;
  }
  if(name==='details') {
    const e=entriesFor(active()).entries.find(e=>e.unitId===id);
    showDialog(e.name,`<p>${escape(e.notes)}</p><p class="muted">${s.detailsDialogHint}</p>`);return;
  }
  if(name==='edit-active') {
    if(!presets().length) return action('new-preset', button);
    return openEditor(active(),active().status!=='custom');
  }
  if(name==='clone-preset'||name==='edit-preset') return openEditor(presets().find(p=>p.id===id),name==='clone-preset');
  if(name==='new-preset') return openEditor({id:`custom-${createId()}`,name:s.defaultPresetName,version:'1.0.0',description:'',status:'custom',updated:today(),sourceIds:[],changelog:[],variants:{general:ensureCoreEntries([],catalog)}});
  if(name==='cancel-editor') {if(!confirm(s.confirmCancelEditor))return;draft=null;render();return;}
  if(name==='save-preset') {
    captureDraft(); if(!$('#preset-form').reportValidity())return;
    validatePreset(draft,catalog);draft.updated=today();draft.changelog=[...draft.changelog,s.editChangelog(draft.updated)].slice(-100);
    const i=state.customPresets.findIndex(p=>p.id===draft.id);
    if(i<0){if(state.customPresets.length>=100)throw new Error(s.errMaxPresets);state.customPresets.push(clone(draft));}else state.customPresets[i]=clone(draft);
    state.activePreset=draft.id;draft=null;const saved=await persist();render();toast(saved?s.toastPresetSaved:s.toastPresetInMemory);return;
  }
  if(name==='use-preset'){state.activePreset=id;await persist();page='dashboard';location.hash='dashboard';render();return;}
  if(name==='delete-preset'){if(!confirm(s.confirmDeletePreset))return;state.customPresets=state.customPresets.filter(p=>p.id!==id);if(state.activePreset===id)state.activePreset=presets()[0]?.id ?? null;await persist();render();return;}
  if(['move-up','move-down','remove-entry'].includes(name)) {
    captureDraft();const rows=draft.variants[draftKey],i=Number(button.dataset.index);
    if(name==='remove-entry'){if(isCoreUnit(rows[i]?.unitId))return;rows.splice(i,1);}
    // Swap with the neighbour shown on screen: core rows and other categories are hidden from the list.
    else {const j=button.dataset.target===''||button.dataset.target===undefined?-1:Number(button.dataset.target);if(Number.isInteger(j)&&j>=0&&j<rows.length&&!isCoreUnit(rows[j]?.unitId))[rows[i],rows[j]]=[rows[j],rows[i]];}
    draft.variants[draftKey]?.forEach((r,i)=>r.priority=i+1);render();return;
  }
  if(name==='add-entry') {
    captureDraft();const rows=draft.variants[draftKey];
    if(rows.length>=100)throw new Error(s.errMaxUnitsInSet);
    const usedIn=kind=>rows.filter(e=>unitById(catalog,e.unitId)?.kind===kind).length;
    const limits=Object.fromEntries(catalog.categories.map(c=>[c.id,{used:usedIn(c.id),limit:c.slotLimit}]));
    const free=units.filter(u=>u.enabled && !isCoreUnit(u.id) && (editorCategory==='all'||u.kind===editorCategory) && !rows.some(e=>e.unitId===u.id));
    if(!free.some(u=>limits[u.kind].limit===null || limits[u.kind].used<limits[u.kind].limit))throw new Error(editorCategory==='all'?s.errNoAvailableUnitsAll:s.errNoAvailableUnitsCat);
    openPicker(s.addUnitDialogTitle,{units:free,limits,hint:s.addUnitDialogHint,confirmLabel:s.btnAdd,onConfirm:async ids=>{
      const list=draft.variants[draftKey],added=[];
      for(const unitId of ids){
        const u=unitById(catalog,unitId);
        if(!u || !u.enabled)throw new Error(s.errSelectEnabledUnit);
        if(list.some(e=>e.unitId===u.id))throw new Error(s.errUnitAlreadyInSet);
        const goal = isFixedCapOnlyUnit(u) && supportsLevel(u) && catalog.targetModes.some(m => m.id === 'fixed' && m.enabled) ? fixedGoal(u, profile()) : null;
        added.push({unitId:u.id,name:u.name,roleId:catalog.roles.find(r=>r.enabled)?.id,promotionId:null,mode:goal !== null ? 'fixed' : (catalog.targetModes.find(m=>m.enabled && ['none','optional'].includes(m.id))?.id ?? 'none'),value:goal,priority:list.length+added.length+1,notes:''});
      }
      if(list.length+added.length>100)throw new Error(s.errMaxUnitsInSet);
      validateDeck([...list,...added],catalog);
      list.push(...added);closeDialog();render();
    }});return;
  }
  if(name==='snapshot'){
    if(demo){toast(s.toastDemoSnapshot);return startDialog();}
    if(state.profile.wave===null) {toast(s.toastEnterWaveFirst);return go('account');}
    if(!makeSnapshotRoom(state.snapshots))throw new Error(s.errMaxSnapshots(MAX_SNAPSHOTS));
    showDialog(s.snapshotDialogTitle,`<form id="snapshot-form"><label>${s.fieldSnapshotLabel}<input name="label" value="${escape(s.defaultSnapshotLabel(fmt(state.profile.wave)))}" maxlength="100" required></label><p class="muted">${s.snapshotDialogHint}</p><div class="dialog-actions"><button class="button primary">${icon('save')} ${s.btnSave}</button></div></form>`);return;
  }
  if(name==='delete-snapshot'){if(!confirm(s.confirmDeleteSnapshot))return;state.snapshots=state.snapshots.filter(sn=>sn.id!==id);await persist();render();return;}
  if(name==='export')return exportState();
  if(name==='copy-later'){dataSafety.later();render();return;}
  if(name==='export-corrupt')return download(corrupt,'gc-planner-recovery.json');
  if(name==='clear-corrupt'){if(!confirm(s.confirmClearCorrupt))return;backupPending=true;if(await persist(state,{allowRecovery:true}))corrupt=null;render();return;}
}
document.addEventListener('input',event=>{
  if(event.target.id==='picker-search'){picker.setSearch(event.target.value);return;}
  // A ratio and the level it means at the current wave are two views of one number.
  const row=event.target.closest?.('.editor-row'),wave=profile().wave;
  if(row&&draft&&wave>0){
    const ratioInput=row.querySelector('[data-field="value"]'),levelInput=row.querySelector('[data-ratio-level]');
    if(levelInput&&event.target===ratioInput)levelInput.value=Number(ratioInput.value)>0?ratioTarget(wave,Number(ratioInput.value)):'';
    else if(ratioInput&&event.target===levelInput)ratioInput.value=ratioForLevel(Number(levelInput.value),wave)??'';
  }
});
// Enter commits an account field and moves on, like filling a column in a sheet.
document.addEventListener('keydown',event=>{
  if(event.key!=='Enter'||!event.target.matches?.('#account-form input'))return;
  event.preventDefault();
  const fields=[...document.querySelectorAll('#account-form input')],next=fields[fields.indexOf(event.target)+1];
  if(next){next.focus();next.select?.();}else event.target.blur();
});
document.addEventListener('click',event=>{
  for(const open of document.querySelectorAll('details.menu[open]'))if(!open.contains(event.target))open.removeAttribute('open');
  if(saveInProgress){event.preventDefault();toast(ui().toastSaveInProgress);return;}
  const button=event.target.closest('[data-action],[data-view],[data-filter],[data-editor-category],[data-lang],[data-pick],[data-pick-category]');
  if(!button)return;
  if(button.dataset.pick){picker.toggle(button.dataset.pick,button);return;}
  if(button.dataset.pickCategory){if(picker.setCategory(button.dataset.pickCategory))showDialog(dialogTitle,picker.body(),true);return;}
  if(button.dataset.lang){switchLanguage(button.dataset.lang);return;}
  if(button.dataset.action)action(button.dataset.action,button).catch(err=>toast(err.message));
  if(button.dataset.view){view=button.dataset.view;render();}
  if(button.dataset.filter){filter=button.dataset.filter;render();}
  if(button.dataset.editorCategory){captureDraft();editorCategory=button.dataset.editorCategory;render();}
});
document.addEventListener('submit',async event=>{
  event.preventDefault();const f=event.target;
  if(saveInProgress){toast(ui().toastSaveInProgress);return;}
  if (f.id === 'equipment-form') {
    if (demo) { startDialog(); return; }
    if (equipmentEditor.save()) { const saved = await persist(); closeDialog(); render(); toast(saved ? equipmentText().saved : ui().toastSavedMemory); }
    else showEquipment();
    return;
  }
  const data=new FormData(f), s=ui();
  try {
    if(f.id==='wizard-form'){
      if(!onboarding.isOpen())return;
      if(onboarding.submit(data))await finishOnboarding();else showWizard();
      return;
    }
    if(f.id==='level-form'){const u=unitById(catalog,f.dataset.id);if(supportsLevel(u)){const p=clone(state.profile);p.levels[f.dataset.id]=numberValue(data.get('level'),{nullable:true,min:minLevel(u),max:levelLimit(u)});if(supportsPromotion(u) && data.get('promotion')!==null){const promotion=data.get('promotion');if(promotion)p.promotions[f.dataset.id]=promotion;else delete p.promotions[f.dataset.id];}validateProfile(p,catalog);state.profile=p;touchHistory();}}
    else if(f.id==='snapshot-form'){
      const label=data.get('label').trim();if(!label)throw new Error(s.errEnterSnapshotLabel);
      const room=makeSnapshotRoom(state.snapshots);if(!room)throw new Error(s.errMaxSnapshots(MAX_SNAPSHOTS));
      state.snapshots=[...room,{id:createId(),label,createdAt:new Date().toISOString(),profile:snapshotProfile(state.profile),preset:clone(active())}];
    } else return;
    const saved=await persist();$('#modal').close();render();toast(saved?s.toastSavedBrowser:s.toastSavedMemory);
  } catch(err){const error=f.querySelector('.form-error');if(error)error.textContent=err.message;else toast(err.message);}
});
document.addEventListener('change',async event=>{
  const el=event.target, s=ui();
  try{
    if(el.dataset?.account){await accountChange(el);return;}
    if (equipmentEditor.isOpen() && equipmentEditor.change(event)) { showEquipment(); return; }
    if(el.id==='preset-select'){if(saveInProgress){render();return;}state.activePreset=el.value;await persist();render();}
    if(el.id==='sort-select'){sort=el.value;refreshLive();}
    if(el.id==='build-import'){
      const file=el.files[0];el.value='';if(!file)return;
      offerBuild(await readJsonFile(file));
    }
    if(el.id==='wizard-import'){
      const file=el.files[0];if(!file||!onboarding.isOpen())return;
      try{
        const build=await readJsonFile(file);
        importBuild(build,catalog,{id:'custom-preview',today:today()});
        onboarding.setImported(build);
      }catch(err){onboarding.setImported(null,err.message);}
      showWizard();
    }
    if(el.id==='compare-a'||el.id==='compare-b'){if(el.id==='compare-a')compareA=el.value;else compareB=el.value;render();}
    if(el.dataset.field==='mode'||el.dataset.field==='unitId'){captureDraft();render();}
    if(el.id==='import-file'){
      const file=el.files[0];if(!file)return;checkBackupSize(file.size);
      showRestore(await file.text());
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
  if(saveInProgress){location.hash=page;return;}
  if(handleBuildLink())return;
  const next=location.hash.slice(1);
  if(legacyRoute(next)){location.hash=legacyRoute(next);return;}
  if(!ROUTES.includes(next)||next===page)return;
  if(page==='presets'&&draft&&next!=='presets'){if(!confirm(ui().confirmLeaveEditor)){location.hash='presets';return;}draft=null;}
  page=next;render();window.scrollTo(0,0);
});
window.addEventListener('beforeunload',e=>{if(draft||equipmentEditor.hasChanges()||storageError||saveInProgress||quietSave){e.preventDefault();e.returnValue='';}});
// Events are hints: read the actual latest value instead of adopting a queued,
// potentially obsolete event. Dirty editors and failed writes keep their state.
window.addEventListener('storage',e=>{
  if(e.key===LANG_STORAGE_KEY&&e.newValue){switchLanguage(e.newValue);return;}
  if(e.key!==KEY&&e.key!==null)return;
  const s = ui();
  if(saveInProgress||quietSave){saveConflict=true;storageError=s.saveConflictBody;toast(storageError);return;}
  if(draft||equipmentEditor.hasChanges()||$('#modal').open||storageError){
    if(draft)captureDraft();
    if(equipmentEditor.isOpen())equipmentEditor.capture();
    saveConflict=true;storageError=s.saveConflictBody;toast(storageError);render();return;
  }
  try {
    const raw=saveStore.current();
    if(raw===null){saveConflict=true;storageError=s.saveConflictBody;render();return;}
    adoptSave(raw);saveStore.accept(raw);demo=false;
    equipmentEditor.discard();render();toast(s.toastTabSynced);
  } catch {saveConflict=true;storageError=s.saveConflictBody;render();toast(s.toastTabIncompatible);}
});
// Replaces the in-memory state with a stored save, or throws and changes nothing.
// A save that had to be adjusted is backed up before the next write.
function adoptSave(raw){
  const input=parseBackup(raw),prepared=prepareState(input,catalog,builtins);
  state=prepared.state;loadNotices=prepared.notices;
  backupPending=JSON.stringify(input)!==JSON.stringify(state);
}
async function init(){
  let savedLang = null;
  try { savedLang = localStorage.getItem(LANG_STORAGE_KEY); } catch {}
  setLang(startLang(savedLang, window.navigator?.languages));
  syncDocumentMeta();
  const get=async name=>{const r=await fetch(`./data/${name}.json`);if(!r.ok)throw new Error(ui().errFetchFailed(name));return r.json();};
  const [p,c,s]=await Promise.all([get('presets'),get('catalog'),get('sources')]);
  builtins=p.presets;
  catalog=localizeCatalogData(validateCatalog(c), getLang());
  units=catalog.units;
  sources=s;
  builtins.forEach(p=>validatePreset(p,catalog));
  state=initialState();
  try {
    const raw=saveStore.current();saveStore.accept(raw);
    if(raw!==null) {
      try {adoptSave(raw);} catch(err) {corrupt=raw;storageError=ui().toastCorruptLoaded(err.message);}
      if(corrupt===null){dataSafety.watch();if(backupPending)await persist();}
    } else demo=true;
  } catch {storageError=ui().toastStorageBlocked;}
  const hash=location.hash.slice(1);if(ROUTES.includes(hash))page=hash;else if(legacyRoute(hash)){page=legacyRoute(hash);location.hash=page;}
  // Esc closes the dialog natively: ask first when gear is unsaved, and clean up once it is closed.
  // The event is late: by then another dialog may already be open, and that one is left alone.
  $('#modal').addEventListener?.('cancel',e=>{if(!confirmCloseEquipment())e.preventDefault();});
  $('#modal').addEventListener?.('close',()=>{if(!$('#modal').open)dialogClosed();});
  render();
  boot?.started();
  if(corrupt===null)handleBuildLink();
  // Offline support needs a secure context (HTTPS or localhost); plain-HTTP LAN previews simply skip it.
  if(window.isSecureContext&&window.navigator?.serviceWorker)window.navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
init().catch(err=>{
  console.error(err);
  if(boot){boot.fail();return;}
  $('#app').innerHTML=`<div class="loading"><strong>${escape(ui().loadFailedTitle)}</strong><span>${escape(err.message)}</span><p>${escape(ui().loadFailedHint)}</p></div>`;
});
