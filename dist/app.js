import { clone, initialState, demoProfile, newProfile, validateState, validatePreset, validateProfile, numberValue,
  analyze as coreAnalyze, sortUpgrades, compareSnapshots, entriesFor } from './core.js';

import { validateCatalog, unitById, promotionById, supportsPromotion, slotUsage, validateDeck, levelLimit, migrateV1 } from './catalog.js';
import { createAdmin } from './admin.js';

const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => n === null || n === undefined ? '—' : new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 }).format(n);
const ratio = n => n === null || n === undefined ? '—' : new Intl.NumberFormat('en-US', { maximumFractionDigits: 5 }).format(n);
const date = value => new Date(value).toLocaleString('uk-UA', { dateStyle: 'medium', timeStyle: 'short' });
const signed = n => n === null ? '—' : `${n > 0 ? '+' : ''}${fmt(n)}`;
const labelDH = key => key === 'general' ? 'Базові цілі' : catalog?.dhModes.find(d => d.id === String(key))?.name ?? `DH +${key}`;
const dhKeys = () => ['general', ...catalog.dhModes.map(d => d.id)];
const analyze = (preset, p, dh = p.dh) => coreAnalyze(preset,p,dh,catalog);
const options = (items, selected, empty = null) => (empty === null ? '' : `<option value="">${escape(empty)}</option>`) + items.filter(x => x.enabled !== false || x.id === selected).map(x => `<option value="${escape(x.id)}" ${x.id === selected ? 'selected' : ''}>${escape(x.name)}${x.enabled === false ? ' (вимкнено)' : ''}</option>`).join('');
const promotionControl = (id,value,attrs,label) => { const u=unitById(catalog,id); return supportsPromotion(u) ? `<label>${label}<select ${attrs}>${options(u.promotions,value,'Не обрано')}</select></label>` : ''; };
const slotSummary = entries => `<div class="slot-summary">${slotUsage(entries,catalog).filter(c=>c.used || c.slotLimit!==null).map(c=>`<span class="mini-tag">${escape(c.name)}: ${c.used}${c.slotLimit===null?'':` / ${c.slotLimit}`}</span>`).join('')}</div>`;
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
const statusLabels = { behind: 'Відстає', close: 'Майже ціль', ready: 'Ціль досягнута', over: 'Вище цілі', unknown: 'Немає даних', untargeted: 'Без числової цілі' };
const KEY = 'gc-planner:v1';
let builtins, units, sources, state, catalog, defaultCatalog, admin, demo = false, demoDh = 0, page = 'dashboard', view = 'cards', filter = 'all', sort = 'relative';
let storageError = '', corrupt = null, draft = null, draftKey = 'general', dragIndex = null, compareA = '', compareB = '', toastTimer;
const presets = () => [...builtins, ...state.customPresets];
const active = () => presets().find(p => p.id === state.activePreset) ?? builtins[0];
const profile = () => demo ? { ...demoProfile(), dh: demoDh } : state.profile;
const avatar = row => {
  const u = units.find(u => u.id === row.unitId) ?? { icon: 'target', color: 'teal' };
  return `<span class="avatar ${u.color}">${icon(u.icon)}</span>`;
};
function toast(message) {
  $('#toast').textContent = message; $('#toast').classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 4500);
}
function persist() {
  if (corrupt !== null) { storageError = 'Попереднє збереження пошкоджене. Спочатку завантажте його копію у розділі «Дані».'; return false; }
  state.updatedAt = new Date().toISOString();
  try {
    validateState(state, builtins);
    localStorage.setItem(KEY, JSON.stringify(state));
    storageError = ''; return true;
  } catch (err) {
    storageError = `Не вдалося зберегти: ${err.message} Експортуйте резервну копію.`;
    toast(storageError); return false;
  }
}
function shell() {
  const nav = [['dashboard', 'grid', 'Огляд акаунта'], ['presets', 'sliders', 'Білди та пресети'], ['history', 'clock', 'Історія прогресу'], ['sources', 'book', 'Джерела та методика'], ['admin', 'sliders', 'Адмінпанель']];
  $('#app').innerHTML = `
    <aside class="sidebar">
      <a class="brand" href="#dashboard">${icon('castle')}<span>GC <b>PLANNER</b><small>GROW. TRACK. PROGRESS.</small></span></a>
      <div class="nav-label">ВАШ ПРОСТІР</div>
      <nav aria-label="Основна навігація">${nav.map(([id, i, name]) => `<a href="#${id}" class="nav-item ${page === id ? 'active' : ''}" ${page === id ? 'aria-current="page"' : ''}>${icon(i)}<span>${name}</span>${id === 'history' && state.snapshots.length ? `<small>${state.snapshots.length}</small>` : ''}</a>`).join('')}</nav>
      <div class="sidebar-bottom"><div class="local-note">${icon('shield')}<strong>Ваш прогрес — у вас</strong><p>Дані зберігаються у цьому браузері. Без реєстрації.</p></div>
      <a href="#data" class="nav-item ${page === 'data' ? 'active' : ''}">${icon('download')}<span>Дані та резервні копії</span></a>
      <div class="sidebar-footer"><span class="dot"></span> Незалежний fan project <span>v0.2</span></div></div>
    </aside>
    <div class="workspace">
      <header class="topbar"><span class="breadcrumb">Мій простір <span>/</span> <b>${({ dashboard: 'Огляд', presets: 'Пресети', history: 'Історія', sources: 'Джерела', data: 'Дані', admin: 'Адмінпанель' })[page]}</b></span>
        <div class="topbar-right"><span class="save-status ${storageError ? 'warn' : ''}">${icon(storageError ? 'info' : 'check')}${demo ? 'Демонстраційний режим' : storageError ? 'Не збережено' : 'Локальне збереження'}</span><button class="profile-chip" data-action="profile"><span>${escape(profile().name.slice(0, 1) || 'G')}</span><b>${escape(profile().name)}</b></button></div>
      </header>
      <main id="main" tabindex="-1">
        ${storageError ? `<div class="notice danger">${icon('info')}<span>${escape(storageError)} <a href="#data">Перейти до даних</a></span></div>` : ''}
        ${demo && page !== 'admin' ? `<div class="demo-banner"><span>${icon('info')} Ви переглядаєте <b>демо-акаунт</b>. Рівні — приклад, а не рекомендація.</span><button data-action="start">Створити свій профіль ${icon('arrow')}</button></div>` : ''}
        <div id="page-content"></div>
      </main>
      <footer class="main-footer"><span>GC Planner <span>·</span> Кожен upgrade має значення.</span><a href="#sources">Про рекомендації ${icon('arrow')}</a></footer>
    </div>`;
}
function render() {
  shell();
  $('#page-content').innerHTML = page === 'dashboard' ? dashboard() : page === 'presets' ? presetPage() : page === 'history' ? historyPage() : page === 'sources' ? sourcesPage() : page === 'admin' ? admin.render() : dataPage();
}
const heading = (eyebrow, title, sub, actions = '') => `<div class="page-heading"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${sub}</p></div><div class="heading-actions">${actions}</div></div>`;
const sourceLinks = p => p.sourceIds.map(id => {
  const s = sources.find(s => s.id === id);
  return s ? `<a href="${escape(s.url)}" target="_blank" rel="noopener noreferrer">${escape(s.title)} ↗</a>` : `<span>Джерело ${escape(id)} не знайдено</span>`;
}).join(' · ');
function dashboard() {
  const p = profile(), preset = active(), a = analyze(preset, p), upgrades = sortUpgrades(a.rows, sort);
  const needs = a.rows.filter(r => r.deficit > 0).length, reached = a.rows.filter(r => ['ready', 'over'].includes(r.status)).length;
  const unconfiguredDH=p.dh>0 && !a.specific;
  const readiness = a.readiness === null || unconfiguredDH ? '—' : Math.floor(a.readiness);
  const visible = a.rows.filter(r => filter === 'all' || (filter === 'attention' ? r.deficit > 0 : filter === 'ready' ? ['ready', 'over'].includes(r.status) : r.mode === 'none' || r.mode === 'optional'));
  return heading('ACCOUNT OVERVIEW', 'Ваш замок. Ваш наступний крок.', 'Менше підрахунків. Більше зрозумілого прогресу.',
      `<button class="button secondary" data-action="snapshot">${icon('save')} Зберегти знімок</button><button class="button primary" data-action="profile">${icon('edit')} Оновити прогрес</button>`) +
    `<section class="stats-grid" aria-label="Поточний стан">
      <div class="stat-card"><div class="stat-label">${icon('flag')} ПОТОЧНА ХВИЛЯ</div><div class="stat-value">${fmt(p.wave)}</div><div class="stat-foot">Ваша точка відліку <button class="text-button" data-action="profile" aria-label="Змінити хвилю">${icon('edit')}</button></div></div>
      <div class="stat-card build-stat"><div class="stat-label">${icon('bolt')} ОБРАНИЙ БІЛД</div><label class="sr-only" for="preset-select">Обрати пресет</label><select id="preset-select" class="stat-select">${presets().map(x => `<option value="${escape(x.id)}" ${x.id === preset.id ? 'selected' : ''}>${escape(x.name)}${x.status === 'archived' ? ' · архів' : ''}</option>`).join('')}</select><div class="stat-foot"><span class="mini-tag">${preset.status === 'custom' ? 'Власний' : preset.status === 'archived' ? 'Архів · 2022' : 'Community'}</span> v${escape(preset.version)}</div></div>
      <div class="stat-card"><div class="stat-label">${icon('sword')} DEVIL HORN</div><label class="sr-only" for="dh-select">Поточний DH</label><select id="dh-select" class="stat-select">${dhKeys().filter(k => k !== 'general' && (catalog.dhModes.find(d=>d.id===k)?.enabled || Number(k)===p.dh)).map(k => `<option value="${k}" ${Number(k) === p.dh ? 'selected' : ''}>${escape(labelDH(k))}</option>`).join('')}</select><div class="stat-foot">${a.specific ? 'Власні цілі для цього DH' : 'Порівняння з базовими цілями'}</div></div>
      <div class="stat-card readiness-stat"><div><div class="stat-label">ВІДПОВІДНІСТЬ ЦІЛЯМ</div><div class="stat-value">${readiness}<small>${a.readiness === null || unconfiguredDH ? '' : '%'}</small></div><div class="stat-foot">${a.known} / ${a.total} цілей із даними</div></div><div class="ring" style="--progress:${unconfiguredDH?0:a.readiness ?? 0}"><span>${icon('shield')}</span></div></div>
    </section>
    ${state.migrationNotes?.length ? `<div class="notice amber-note"><span>Дані перенесено на модель базових героїв. <a href="#data">Переглянути звіт перенесення (${state.migrationNotes.length})</a></span></div>` : ''}
    <section class="roster-coverage"><strong>Набір цілей · заповнення слотів</strong>${slotSummary(a.rows)}<p>Це може бути частковий список для відстеження, а не повна ігрова колода. Ліміти налаштовуються в <a href="#admin">адмінпанелі</a>.</p></section>
    ${unconfiguredDH ? `<div class="notice amber-note"><span>Для ${escape(labelDH(String(p.dh)))} немає окремого набору. Нижче — базові орієнтири; DH-відсоток не розраховується. <button class="text-button" data-action="edit-dh">Налаштувати цей DH →</button></span></div>` : ''}
    ${a.rows.some(r=>r.promotionMismatch || r.targetAboveCap) ? '<div class="notice amber-note">Перевірте promotions або цілі понад задану межу рівня. Такі записи не потрапляють у чергу прокачки; загальний відсоток приховано.</div>' : ''}
    ${preset.status === 'archived' ? '<div class="notice amber-note">Архівний пресет 2022 року. Його актуальність для сучасної meta не підтверджена.</div>' : ''}
    <div class="dashboard-grid">
      <div class="roster">
        <div class="section-heading"><div><h2>Ваш склад <span class="count">${a.rows.length}</span></h2><p>Поточні рівні поруч із вашими орієнтирами</p></div><div class="segmented" aria-label="Вигляд"><button data-view="cards" class="${view === 'cards' ? 'selected' : ''}" aria-label="Картки" aria-pressed="${view === 'cards'}">${icon('grid')}</button><button data-view="table" class="${view === 'table' ? 'selected' : ''}" aria-label="Таблиця" aria-pressed="${view === 'table'}">${icon('list')}</button></div></div>
        <div class="filter-tabs" aria-label="Фільтр юнітів">${[['all','Усі',a.rows.length],['attention','Потребують уваги',needs],['ready','У цілі',reached],['support','Без цілі',a.rows.filter(r => ['none','optional'].includes(r.mode)).length]].map(([id,name,count])=>`<button class="${filter === id ? 'selected' : ''}" data-filter="${id}" aria-pressed="${filter === id}">${name} <span>${count}</span></button>`).join('')}</div>
        ${visible.length ? view === 'cards' ? `<div class="unit-grid">${visible.map(unitCard).join('')}</div>` : tableView(visible) : '<div class="empty small">У цій категорії поки немає юнітів.</div>'}
        <div class="method-note">${icon('info')}<p>Цілі — орієнтири вибраного пресету. Вони не враховують предмети, skill tree та ефективність за золото. <a href="#sources">Як рахуємо →</a></p></div>
      </div>
      <aside class="insights">
        <section class="panel upgrades-panel"><div class="panel-title"><span class="accent-icon">${icon('up')}</span><h2>Що прокачати далі?</h2></div><p class="muted">Ваші найбільші відставання від цілі</p>
          <label class="sort-label" for="sort-select">Порядок <select id="sort-select"><option value="relative" ${sort === 'relative' ? 'selected' : ''}>За відносним відставанням</option><option value="absolute" ${sort === 'absolute' ? 'selected' : ''}>За кількістю рівнів</option><option value="priority" ${sort === 'priority' ? 'selected' : ''}>За пріоритетом пресету</option></select></label>
          ${upgrades.length ? `<ol class="upgrade-list">${upgrades.slice(0, 5).map((r, i) => `<li><span class="rank">${i + 1}</span><div class="upgrade-body"><div><strong>${escape(r.name)}</strong><span class="deficit">+${fmt(r.deficit)}</span></div><small>${fmt(r.current)} <span>→</span> ${fmt(r.target)} <span>·</span> ${Math.round((1 - r.progress) * 100)}% до цілі</small><div class="progress ${r.status}"><span style="width:${Math.min(100, r.progress * 100)}%"></span></div></div></li>`).join('')}</ol>` : `<div class="empty small">${icon(a.complete ? 'check' : 'edit')}<strong>${a.complete ? 'Числові цілі досягнуті' : 'Додайте свої рівні'}</strong><span>${a.complete ? 'Можна переглянути наступні цілі.' : 'Після введення даних тут з’явиться черга покращень.'}</span></div>`}
          <button class="button full secondary" data-action="edit-active">${icon('sliders')} Налаштувати цілі ${icon('arrow')}</button>
        </section>
        <section class="panel dh-panel"><div class="panel-title">${icon('sword')}<h2>Орієнтири Devil Horn</h2></div><p class="muted">Відповідність окремим DH-цілям</p>
          <div class="dh-list">${catalog.dhModes.filter(d=>d.enabled && d.id!=='0').map(({id:k}) => {
            const d = analyze(preset, p, Number(k));
            return `<div><span>${escape(labelDH(k))}</span><span class="${d.specific ? 'accent-text' : 'muted'}">${d.specific ? d.readiness === null ? 'Немає даних' : `${Math.floor(d.readiness)}%` : 'Цілі не задані'}</span></div>`;
          }).join('')}</div><p class="fine-print">Базові ratio не визначають готовність до DH. Додайте власні набори в редакторі. Відсоток — відповідність цілям, а не шанс перемоги.</p>
        </section>
        <div class="source-strip">${icon('book')}<div><strong>Рекомендації з джерелами</strong><span>${sourceLinks(preset) || 'Власний пресет користувача'}</span></div></div>
      </aside>
    </div>`;
}
function unitCard(r) {
  const percentage = r.progress === null ? '—' : `${Math.round(r.progress * 100)}%`;
  return `<article class="unit-card ${r.status}">
    <div class="unit-card-top">${avatar(r)}<span class="badge ${r.status}"><span class="badge-dot"></span>${statusLabels[r.status]}</span></div>
    <h3>${escape(r.name)}</h3><div class="unit-role">${escape(r.role)}${r.promotion ? ` <span>·</span> ціль: ${escape(r.promotion)}` : ''}</div>
    ${r.promotion ? `<div class="promotion-status ${r.promotionMismatch?'warn':''}">Зараз: ${escape(r.actualPromotion || 'не обрано')}</div>` : ''}
    ${r.targetAboveCap?`<div class="promotion-status warn">Ціль перевищує max ${fmt(r.maxLevel)}</div>`:''}
    ${r.currency?`<div class="unit-currency">Валюта: ${escape(r.currency)}</div>`:''}
    <div class="level-line"><strong>${fmt(r.current)}</strong><button class="text-button" data-action="level" data-id="${escape(r.unitId)}" aria-label="Змінити рівень ${escape(r.name)}">${icon('edit')}</button></div>
    ${r.mode === 'none' || r.mode === 'optional' ? `<div class="no-target">${icon('shield')} ${r.mode === 'optional' ? 'Опціональний юніт' : 'Ціль визначається вашим білдом'}</div><div class="unit-bottom"><span>Числову ціль не задано</span><button class="text-button" data-action="details" data-id="${escape(r.unitId)}" aria-label="Примітка для ${escape(r.name)}">${icon('info')}</button></div>` :
      `<div class="target-line"><span>Ціль <b>${fmt(r.target)}</b></span><strong>${percentage}</strong></div><div class="progress ${r.status}" role="progressbar" aria-label="Відповідність цілі ${escape(r.name)}" ${r.progress === null ? '' : `aria-valuenow="${Math.min(100, Math.round(r.progress * 100))}"`} aria-valuemin="0" aria-valuemax="100"><span style="width:${r.progress === null ? 0 : Math.min(100, r.progress * 100)}%"></span></div>
      <div class="unit-bottom"><span class="${r.status}">${r.deficit === null ? 'Введіть хвилю та рівень' : r.deficit > 0 ? `↗ +${fmt(r.deficit)} до цілі` : r.difference > 0 ? `✓ +${fmt(r.difference)} вище цілі` : '✓ Рекомендовану ціль досягнуто'}</span><span>${r.mode === 'ratio' ? `× ${ratio(r.value)}` : 'Fixed'}</span></div>`}
  </article>`;
}
function tableView(rows) {
  return `<div class="table-wrap"><table><thead><tr><th>Юніт</th><th>Поточний</th><th>Ціль</th><th>Ratio зараз</th><th>Різниця</th><th>Статус</th></tr></thead><tbody>${rows.map(r => `<tr><th><button class="text-button" data-action="level" data-id="${escape(r.unitId)}">${escape(r.name)}</button></th><td>${fmt(r.current)}</td><td>${fmt(r.target)}</td><td>${ratio(r.actualRatio)}</td><td>${signed(r.difference)}</td><td><span class="badge ${r.status}">${statusLabels[r.status]}</span></td></tr>`).join('')}</tbody></table></div>`;
}
function presetPage() {
  if (draft) return editorPage();
  return heading('BUILD LIBRARY', 'Знайдіть свою точку відліку.', 'Копіюйте рекомендації, змінюйте ratio та збирайте власний білд.',
    `<button class="button primary" data-action="new-preset">${icon('plus')} Створити пресет</button>`) +
    `<div class="preset-grid">${presets().map(p => `<article class="panel preset-card"><div class="preset-symbol ${p.status === 'archived' ? 'amber' : ''}">${icon(p.id.includes('lightning') ? 'bolt' : 'sliders')}</div><div class="preset-meta"><span class="badge ${p.status === 'archived' ? 'close' : p.status === 'custom' ? 'over' : 'ready'}">${p.status === 'archived' ? 'Архів · 2022' : p.status === 'custom' ? 'Ваш пресет' : 'Community · не офіційний'}</span><span>v${escape(p.version)}</span></div><h2>${escape(p.name)}</h2><p>${escape(p.description)}</p><div class="preset-info">${Object.values(p.variants)[0]?.length ?? 0} юнітів <span>·</span> ${Object.keys(p.variants).length} наборів цілей <span>·</span> ${escape(p.updated)}</div><div class="preset-source">${sourceLinks(p)}</div><details><summary>Історія версії</summary><ul>${p.changelog.map(c => `<li>${escape(c)}</li>`).join('')}</ul></details><div class="preset-actions"><button class="button ${p.id === state.activePreset ? 'secondary' : 'primary'}" data-action="use-preset" data-id="${escape(p.id)}">${p.id === state.activePreset ? icon('check') + ' Обрано' : 'Використати'}</button><button class="button secondary" data-action="clone-preset" data-id="${escape(p.id)}">${icon('copy')} Копія</button>${p.status === 'custom' ? `<button class="icon-button" data-action="edit-preset" data-id="${escape(p.id)}" aria-label="Редагувати ${escape(p.name)}">${icon('edit')}</button><button class="icon-button" data-action="delete-preset" data-id="${escape(p.id)}" aria-label="Видалити ${escape(p.name)}">${icon('trash')}</button>` : ''}</div></article>`).join('')}</div>
    <div class="notice">${icon('info')}<span>Community-пресети — поради гравців, а не гарантія результату. Дата перевірки джерела не означає підтвердження актуальної meta. Копія пресету повністю редагується.</span></div>`;
}
function editorPage() {
  const rows = draft.variants[draftKey];
  return heading('PRESET EDITOR', 'Ваш білд. Ваші правила.', 'Зміни збережуться після натискання «Зберегти пресет».',
    `<button class="button secondary" data-action="cancel-editor">Скасувати</button><button class="button primary" data-action="save-preset">${icon('save')} Зберегти пресет</button>`) +
    `<form id="preset-form"><section class="panel editor-meta"><label>Назва пресету<input name="presetName" value="${escape(draft.name)}" maxlength="100" required></label><label>Версія<input name="presetVersion" value="${escape(draft.version)}" maxlength="40" required></label><label class="wide">Опис<textarea name="presetDescription" maxlength="2000" rows="2">${escape(draft.description)}</textarea></label></section>
      <div class="section-heading"><h2>Набори рекомендацій</h2><span class="muted">Кожен DH налаштовується окремо</span></div>
      <div class="filter-tabs variant-tabs">${dhKeys().map(k => `<button type="button" data-variant="${k}" class="${draftKey === k ? 'selected' : ''}">${escape(labelDH(k))}${Object.hasOwn(draft.variants,k) ? ' ·' : ''}</button>`).join('')}</div>
      ${rows ? `${slotSummary(rows)}<div class="editor-toolbar"><p>Перетягуйте картки або використовуйте ↑ ↓ для зміни пріоритету.</p><div><button type="button" class="button secondary" data-action="add-entry">${icon('plus')} Додати юніта</button>${Object.keys(draft.variants).length > 1 ? '<button type="button" class="text-button" data-action="remove-variant">Видалити набір</button>' : ''}</div></div>
      <div class="editor-rows">${rows.map((r,i) => `<fieldset class="editor-row" data-index="${i}" draggable="true"><legend class="sr-only">${escape(r.name)}</legend><div class="editor-row-top"><span class="row-number">⋮⋮ <b>${i+1}</b></span><strong>${escape(r.name)}</strong><div class="row-controls"><button type="button" class="icon-button" data-action="move-up" data-index="${i}" aria-label="Підняти ${escape(r.name)}" ${i===0?'disabled':''}>↑</button><button type="button" class="icon-button" data-action="move-down" data-index="${i}" aria-label="Опустити ${escape(r.name)}" ${i===rows.length-1?'disabled':''}>↓</button><button type="button" class="icon-button" data-action="remove-entry" data-index="${i}" aria-label="Видалити ${escape(r.name)}">${icon('trash')}</button></div></div><div class="entry-fields">
        <label>Базовий юніт<select data-field="unitId">${options(units.filter(u=>u.id===r.unitId || !rows.some(e=>e.unitId===u.id)),r.unitId)}</select></label>
        <label>Роль<select data-field="roleId">${options(catalog.roles,r.roleId)}</select></label>
        ${promotionControl(r.unitId,r.promotionId,'data-field="promotionId"','Рекомендований promotion')}
        ${!supportsPromotion(unitById(catalog,r.unitId))?'<div class="no-promotion">Без налаштованих promotions</div>':''}
        <label>Тип цілі<select data-field="mode">${options(catalog.targetModes,r.mode)}</select></label>
        <label>${r.mode==='ratio'?'Ratio':r.mode==='fixed'?'Рівень':'Числова ціль'}<input data-field="value" type="number" value="${r.value ?? ''}" min="${r.mode==='ratio'?'0.000001':'1'}" max="${r.mode==='ratio'?'100':levelLimit(unitById(catalog,r.unitId))}" step="${r.mode==='ratio'?'any':'1'}" ${['none','optional'].includes(r.mode)?'disabled':'required'}></label>
        <label class="entry-note">Примітка<textarea data-field="notes" maxlength="2000" rows="2">${escape(r.notes)}</textarea></label>
      </div></fieldset>`).join('')}</div>
      ${!rows.length ? '<div class="empty">Почніть із кнопки «Додати юніта».</div>' : ''}` :
      `<div class="empty panel">${icon('sliders')}<h3>Для ${escape(labelDH(draftKey))} ще немає цілей</h3><p>Скопіюйте базу та самостійно адаптуйте значення. Автоматичних множників немає.</p><button type="button" class="button primary" data-action="create-variant">${icon('copy')} ${draft.variants.general ? 'Скопіювати базові цілі' : 'Створити порожній набір'}</button></div>`}

    </form><div class="method-note">${icon('info')}<p>Типи «Без цілі» та «Опціонально» не впливають на відсоток відповідності й чергу прокачки. Promotion тут — рекомендація; фактичний promotion зберігається у профілі.</p></div>`;
}
function historyPage() {
  const snaps = [...state.snapshots].sort((a,b) => Date.parse(a.createdAt)-Date.parse(b.createdAt));
  if (!snaps.length) return heading('PROGRESS HISTORY', 'Кожна хвиля — частина історії.', 'Зберігайте стан акаунта й порівнюйте прогрес у часі.',
    `<button class="button primary" data-action="snapshot">${icon('plus')} Зберегти знімок</button>`) +
    '<div class="empty panel history-empty"><div class="empty-symbol">' + icon('clock') + '</div><h2>Ваша історія починається тут</h2><p>Збережіть перший знімок після введення своїх рівнів.<br>Другий відкриє порівняння прогресу.</p><button class="button secondary" data-action="profile">Оновити мій профіль</button></div>';
  if (!snaps.some(s=>s.id===compareA)) compareA=snaps[0].id;
  if (!snaps.some(s=>s.id===compareB)) compareB=snaps.at(-1).id;
  const a=snaps.find(s=>s.id===compareA), b=snaps.find(s=>s.id===compareB);
  const c=compareSnapshots(a,b);
  const nameOf=id=>unitById(b.catalog??catalog,id)?.name ?? unitById(a.catalog??catalog,id)?.name ?? id;
  return heading('PROGRESS HISTORY', 'Подивіться, як далеко ви зайшли.', `${snaps.length} знімків · збережені локально у вашому браузері`,
    `<button class="button primary" data-action="snapshot">${icon('plus')} Зберегти знімок</button>`) +
    `<section class="panel chart-panel"><div class="section-heading"><h2>Хвилі у часі</h2><span class="mini-tag">Ваш реальний прогрес</span></div>${waveChart(snaps)}</section>
    ${snaps.length > 1 ? `<section class="panel comparison"><div class="section-heading"><h2>Порівняння знімків</h2><span class="muted">Зміна рівнів і ratio</span></div><div class="compare-selectors">${[['compare-a','Від',a],['compare-b','До',b]].map(([id,label,sel])=>`<label>${label}<select id="${id}">${snaps.map(s=>`<option value="${escape(s.id)}" ${s.id===sel.id?'selected':''}>${escape(s.label)} · ${fmt(s.profile.wave)} wave · ${date(s.createdAt)}</option>`).join('')}</select></label>`).join('')}</div>
    ${c.days<=0 ? '<div class="notice amber-note">Оберіть два різні знімки: кінцевий має бути пізнішим за початковий.</div>' : `<div class="comparison-stats"><div><span>Пройдено хвиль</span><strong>${signed(c.waveDelta)}</strong><small>${fmt(a.profile.wave)} → ${fmt(b.profile.wave)}</small></div><div><span>Середньо хвиль / день</span><strong>${fmt(c.wavesPerDay)}</strong><small>За ${ratio(c.days)} днів</small></div><div><span>Відповідність поточному пресету</span><strong>${[a,b].map(s=>{const r=analyze(active(),{...s.profile,dh:profile().dh}).readiness;return r===null?'—':`${Math.floor(r)}%`;}).join(' → ')}</strong><small>Обидва знімки оцінено за однаковими поточними цілями</small></div></div>
    <div class="table-wrap"><table><thead><tr><th>Юніт</th><th>Від</th><th>До</th><th>Приріст</th><th>Рівнів / день</th><th>Ratio: від → до</th></tr></thead><tbody>${c.units.map(u=>`<tr><th>${escape(nameOf(u.id))}</th><td>${fmt(u.from)}</td><td>${fmt(u.to)}</td><td class="${u.delta>0?'accent-text':''}">${signed(u.delta)}</td><td>${u.delta===null?'—':fmt(u.delta/c.days)}</td><td>${ratio(u.ratioFrom)} → ${ratio(u.ratioTo)}</td></tr>`).join('')}</tbody></table></div>`}</section>` : '<div class="notice">Збережіть ще один знімок, щоб порівняти рівні, ratio та середній темп прогресу.</div>'}
    <section class="panel"><h2>Збережені знімки</h2><div class="snapshot-list">${[...snaps].reverse().map(s=>`<div><span class="snapshot-icon">${icon('clock')}</span><div><strong>${escape(s.label)}</strong><small>${date(s.createdAt)} · ${escape(s.preset.name)} v${escape(s.preset.version)} · ${escape(labelDH(String(s.profile.dh)))}</small></div><b>${fmt(s.profile.wave)} <small>wave</small></b><button class="icon-button" data-action="delete-snapshot" data-id="${escape(s.id)}" aria-label="Видалити знімок ${escape(s.label)}">${icon('trash')}</button></div>`).join('')}</div></section>`;
}
function waveChart(snaps) {
  const points=snaps.filter(s=>s.profile.wave!==null);
  if(points.length<2) return '<div class="empty small">Графік з’явиться після двох знімків із заповненою хвилею.</div>';
  const min=Math.min(...points.map(s=>s.profile.wave)), max=Math.max(...points.map(s=>s.profile.wave)), start=Date.parse(points[0].createdAt), end=Date.parse(points.at(-1).createdAt);
  const coords=points.map(s=>({x:70+(Date.parse(s.createdAt)-start)/Math.max(1,end-start)*850,y:180-(s.profile.wave-min)/Math.max(1,max-min)*145,s}));
  const line=coords.map(p=>`${p.x},${p.y}`).join(' ');
  return `<div class="chart"><svg viewBox="0 0 960 220" role="img" aria-label="Графік хвиль: від ${fmt(points[0].profile.wave)} до ${fmt(points.at(-1).profile.wave)}. Детальні значення у списку знімків."><defs><linearGradient id="chart-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#b8f178" stop-opacity=".2"/><stop offset="100%" stop-color="#b8f178" stop-opacity="0"/></linearGradient></defs>${[35,107,180].map((y,i)=>`<line x1="70" x2="920" y1="${y}" y2="${y}" stroke="#2b3631" stroke-dasharray="3 5"/><text x="0" y="${y+4}" fill="#97a59c" font-size="12">${fmt(max-(max-min)*i/2)}</text>`).join('')}<polygon points="70,190 ${line} 920,190" fill="url(#chart-fill)"/><polyline points="${line}" fill="none" stroke="#b8f178" stroke-width="3"/>${coords.map(p=>`<circle cx="${p.x}" cy="${p.y}" r="4" fill="#b8f178"><title>${escape(date(p.s.createdAt))}: ${fmt(p.s.profile.wave)}</title></circle>`).join('')}<text x="70" y="215" fill="#97a59c" font-size="12">${escape(new Date(start).toLocaleDateString('uk-UA'))}</text><text x="920" y="215" text-anchor="end" fill="#97a59c" font-size="12">${escape(new Date(end).toLocaleDateString('uk-UA'))}</text></svg></div>`;
}
function sourcesPage() {
  return heading('KNOWLEDGE BASE', 'За кожною цифрою — джерело.', 'Що ми знаємо, звідки беремо рекомендації та як рахуємо прогрес.') +
    `<section class="panel methodology"><h2>Прозора методика</h2><div class="formula">Target level = ceil(current wave × target ratio)</div><p>Ціль округлюється вгору до цілого рівня. Fixed level задається без прив’язки до хвилі. Optional і No target не беруть участі у рейтингу.</p><div class="method-columns"><div><h3>Відповідність цілям</h3><p>Середнє значення min(current / target, 1) для всіх числових цілей. Всі цілі мають однакову вагу. Надлишок одного юніта не компенсує відставання іншого. Якщо бракує хвилі або рівня — загальний відсоток не показуємо.</p></div><div><h3>Черга прокачки</h3><p>За замовчуванням — найбільше відносне відставання (1 − current / target). Альтернативи: кількість потрібних рівнів та порядок пресету. Це не розрахунок приросту DPS на одиницю золота.</p></div><div><h3>Кольори — правила інтерфейсу</h3><p>Менше 80% — червоний; 80–99% — жовтий; 100–110% — зелений; понад 110% — синій. Ці пороги обрані для наочності, вони не є правилами Grow Castle.</p></div><div><h3>Devil Horn</h3><p>Якщо для DH немає окремого набору, показуємо базові цілі та явно позначаємо це. У списку DH немає відсотка без окремих цілей. Навіть 100% не гарантує проходження: предмети, skill tree і тактика тут не моделюються.</p></div></div></section>
    <div class="section-heading"><h2>Реєстр джерел</h2><span class="muted">Переглянуто 20 жовтня 2026</span></div><div class="sources-grid">${sources.map(s=>`<article class="panel source-card"><span class="mini-tag">${escape(s.kind)}</span><h3><a href="${escape(s.url)}" target="_blank" rel="noopener noreferrer">${escape(s.title)} ↗</a></h3><div class="source-author">${escape(s.author)} · ${escape(s.published)}</div><p>${escape(s.summary)}</p><div class="source-limits">${icon('info')}<span>${escape(s.limitations)}</span></div></article>`).join('')}</div>
    <section class="panel"><h2>Оновлення рекомендацій</h2><p class="muted">Це curated стартові дані, а не автоматична стрічка meta. Власний пресет можна змінити у редакторі. Для оновлення вбудованої бібліотеки власник сайту редагує data/presets.json і data/sources.json, підвищує версію та додає changelog. Копії користувачів не перезаписуються.</p></section>`;
}
function dataPage() {
  return heading('YOUR DATA', 'Ваш прогрес під вашим контролем.', 'Резервні копії та перенесення даних між браузерами.') +
    `<div class="data-grid"><section class="panel"><span class="accent-icon">${icon('download')}</span><h2>Резервна копія</h2><p>Завантажте профіль, власні пресети та всі знімки одним JSON-файлом. Очищення даних браузера видалить локальне збереження.</p><button class="button primary" data-action="export">${icon('download')} Експортувати дані</button><small class="block muted">Останнє збереження: ${state.updatedAt ? date(state.updatedAt) : 'ще не збережено'}</small></section>
    <section class="panel"><span class="accent-icon">${icon('upload')}</span><h2>Відновити з файлу</h2><p>Файл спочатку перевіряється. Перед заміною можна завантажити поточну копію. Імпорт відновлює всі дані з обраного файлу.</p><label class="button secondary file-button">${icon('upload')} Обрати JSON-файл<input type="file" id="import-file" accept=".json,application/json"></label><small class="block muted">GC Planner v2, міграція v1 · максимум 5 МБ</small></section></div>
    ${corrupt !== null ? `<section class="panel"><h2>Відновлення пошкодженого збереження</h2><p>Оригінал залишається у браузері. Завантажте його, перш ніж дозволити нове збереження.</p><button class="button secondary" data-action="export-corrupt">Завантажити оригінал</button><button class="button secondary" data-action="clear-corrupt">Почати нове збереження</button></section>` : ''}
    ${state.migrationNotes?.length ? `<section class="panel"><h2>Звіт перенесення v1 → v2</h2><ul>${state.migrationNotes.map(n=>`<li>${escape(n)}</li>`).join('')}</ul><button class="button secondary" data-action="export-legacy">Завантажити оригінал v1 з цього браузера</button></section>` : ''}
    <section class="panel"><h2>Довідники та конфігурація</h2><p>Базові юніти, promotions, ролі, валюти, категорії й ліміти слотів налаштовуються в <a href="#admin">адмінпанелі</a>. Повна резервна копія включає ці налаштування. Окремий catalog.json експортується в адмінпанелі.</p><p class="muted">Конфігурація локальна. Серверної авторизації та спільного адмінського сховища поки немає.</p><button class="button secondary" data-action="demo">${icon('target')} ${demo ? 'Повернутися до мого профілю' : 'Переглянути демо'}</button></section>`;
}
function showDialog(title, body, wide = false) {
  const modal=$('#modal'); modal.classList.toggle('wide-dialog',wide);
  modal.innerHTML=`<div class="dialog-heading"><h2>${title}</h2><button class="icon-button" data-action="close-modal" aria-label="Закрити">${icon('close')}</button></div>${body}`;
  modal.showModal();
}
function profileDialog(start = false) {
  const p = start || demo ? clone(state.profile) : clone(profile());
  const ids=[...new Set([...entriesFor(active(),p.dh).entries.map(e=>e.unitId),...Object.keys(p.levels),'town-archers','castle'])];
  const list=ids.map(id=>unitById(catalog,id)).filter(Boolean);
  showDialog('Оновити прогрес', `<form id="profile-form"><p class="muted">Рівень належить базовому юніту. Для героя оберіть фактичну гілку зі списку; порожній рівень — «немає даних».</p><div class="form-grid"><label>Назва профілю<input name="name" value="${escape(p.name)}" maxlength="100" required></label><label>Поточна хвиля<input name="wave" type="number" min="1" max="1000000000" step="1" value="${p.wave ?? ''}"></label><label>Devil Horn<select name="dh">${options(catalog.dhModes,String(p.dh))}</select></label></div><div class="profile-unit-list">${list.map(u=>`<div class="profile-unit"><div><strong>${escape(u.name)}</strong><small>${escape(catalog.categories.find(c=>c.id===u.kind)?.name ?? '')}${u.currencyId?` · ${escape(catalog.currencies.find(c=>c.id===u.currencyId)?.name ?? '')}`:''}</small></div><label>Рівень${u.maxLevel===null?'':` (max ${fmt(u.maxLevel)})`}<input type="number" name="level:${u.id}" value="${p.levels[u.id] ?? ''}" min="0" max="${levelLimit(u)}" step="1" placeholder="Немає даних"></label>${promotionControl(u.id,p.promotions[u.id],`name="promotion:${u.id}"`,'Фактичний promotion')}</div>`).join('')}</div><p class="form-error" role="alert"></p><div class="dialog-actions"><button type="button" class="button secondary" data-action="close-modal">Скасувати</button><button class="button primary" type="submit">${icon('save')} Зберегти профіль</button></div></form>`,true);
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
    if(r.unitId!==oldId)r.promotionId=null;
    r.name=unitById(catalog,r.unitId)?.name ?? r.name;
    if(['none','optional'].includes(r.mode)) r.value=null;
  });
}
function openEditor(p, copy = false) {
  draft=clone(p); draftKey=Object.hasOwn(p.variants,'general')?'general':Object.keys(p.variants)[0];
  if(copy){draft.id=`custom-${crypto.randomUUID()}`;draft.name=`${p.name} · моя копія`;draft.status='custom';draft.version='1.0.0';draft.changelog=[`Копія ${p.name} v${p.version}. Подальші зміни — власні рекомендації.`];}
  page='presets'; location.hash='presets'; render();
}
function download(content, name) {
  const url=URL.createObjectURL(new Blob([content],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportState() { download(JSON.stringify(state,null,2),`gc-planner-${new Date().toISOString().slice(0,10)}.json`); }
async function action(name, button) {
  const id=button?.dataset.id;
  if(name==='go-admin') {$('#modal').close();location.hash='admin';return;}
  if(name==='export-legacy'){const raw=localStorage.getItem(KEY+':backup-v1');if(raw)download(raw,'gc-planner-original-v1.json');else toast('Оригінальна копія v1 відсутня у цьому браузері.');return;}
  if(name==='close-modal') {$('#modal').close();return;}
  if(name==='start'||name==='profile') return profileDialog(name==='start');
  if(name==='level') {
    const e=entriesFor(active(),profile().dh).entries.find(e=>e.unitId===id);
    if(demo) return profileDialog(true);
    showDialog(escape(e.name),`<form id="level-form" data-id="${escape(id)}"><label>Поточний рівень<input name="level" type="number" min="0" max="${levelLimit(unitById(catalog,id))}" step="1" value="${state.profile.levels[id]??''}" placeholder="Немає даних" autofocus></label><p class="muted">${escape(e.notes)}</p><p class="form-error" role="alert"></p><div class="dialog-actions"><button class="button primary">Зберегти</button></div></form>`);return;
  }
  if(name==='details') {
    const e=entriesFor(active(),profile().dh).entries.find(e=>e.unitId===id);
    showDialog(escape(e.name),`<p>${escape(e.notes)}</p><p class="muted">Власну ціль можна задати в редакторі пресету.</p>`);return;
  }
  if(name==='edit-dh'){openEditor(active(),active().status!=='custom');draftKey=String(profile().dh);render();return;}
  if(name==='edit-active') return openEditor(active(),active().status!=='custom');
  if(name==='clone-preset'||name==='edit-preset') return openEditor(presets().find(p=>p.id===id),name==='clone-preset');
  if(name==='new-preset') return openEditor({id:`custom-${crypto.randomUUID()}`,name:'Мій білд',version:'1.0.0',description:'',status:'custom',updated:new Date().toISOString().slice(0,10),sourceIds:[],changelog:[],variants:{general:[]}});
  if(name==='cancel-editor') {if(!confirm('Закрити редактор без збереження змін?'))return;draft=null;render();return;}
  if(name==='save-preset') {
    captureDraft(); if(!$('#preset-form').reportValidity())return;
    validatePreset(draft,catalog);draft.updated=new Date().toISOString().slice(0,10);draft.changelog=[...draft.changelog,`${draft.updated}: власне редагування цілей.`].slice(-100);
    const i=state.customPresets.findIndex(p=>p.id===draft.id);
    if(i<0){if(state.customPresets.length>=100)throw new Error('Досягнуто ліміт 100 власних пресетів.');state.customPresets.push(clone(draft));}else state.customPresets[i]=clone(draft);
    state.activePreset=draft.id;draft=null;const saved=persist();render();toast(saved?'Пресет збережено та обрано.':'Пресет у пам’яті. Експортуйте дані.');return;
  }
  if(name==='use-preset'){state.activePreset=id;persist();page='dashboard';location.hash='dashboard';render();return;}
  if(name==='delete-preset'){if(!confirm('Видалити власний пресет? Знімки збережуть його попередні цілі.'))return;state.customPresets=state.customPresets.filter(p=>p.id!==id);if(state.activePreset===id)state.activePreset=builtins[0].id;persist();render();return;}
  if(['move-up','move-down','remove-entry','create-variant','remove-variant'].includes(name)) {
    captureDraft();const rows=draft.variants[draftKey],i=Number(button.dataset.index);
    if(name==='create-variant') draft.variants[draftKey]=clone(draft.variants.general??[]);
    else if(name==='remove-variant') {if(!confirm('Видалити цей набір цілей?'))return;delete draft.variants[draftKey];}
    else if(name==='remove-entry')rows.splice(i,1);
    else {const j=i+(name==='move-up'?-1:1);if(j>=0&&j<rows.length)[rows[i],rows[j]]=[rows[j],rows[i]];}
    draft.variants[draftKey]?.forEach((r,i)=>r.priority=i+1);render();return;
  }
  if(name==='add-entry') {
    captureDraft();if(draft.variants[draftKey].length>=100)throw new Error('Максимум 100 юнітів у наборі.');
    const available=units.filter(u=>u.enabled && !draft.variants[draftKey].some(e=>e.unitId===u.id) && (()=>{const c=catalog.categories.find(c=>c.id===u.kind);return c.slotLimit===null || draft.variants[draftKey].filter(e=>unitById(catalog,e.unitId)?.kind===u.kind).length<c.slotLimit;})());
    if(!available.length)throw new Error('Немає доступних юнітів: перевірте довідник або місткість слотів в адмінпанелі.');
    showDialog('Додати юніта',`<form id="entry-form"><label>Базовий юніт<select name="unit">${catalog.categories.map(c=>{const list=available.filter(u=>u.kind===c.id);return list.length?`<optgroup label="${escape(c.name)}">${options(list,null)}</optgroup>`:'';}).join('')}</select></label><p class="muted">Нові базові юніти та їхні promotions додаються в <a href="#admin" data-action="go-admin">адмінпанелі довідників</a>. У набір додається один базовий герой; його гілку оберіть після додавання.</p><p class="form-error" role="alert"></p><div class="dialog-actions"><button class="button primary">Додати</button></div></form>`);return;
  }
  if(name==='snapshot'){
    if(demo){toast('Спочатку створіть свій профіль. Демонстраційні дані не записуються в історію.');return profileDialog(true);}
    if(state.profile.wave===null) {toast('Спочатку введіть поточну хвилю.');return profileDialog();}
    if(state.snapshots.length>=1000)throw new Error('Досягнуто ліміт 1000 знімків. Експортуйте архів.');
    showDialog('Зберегти знімок',`<form id="snapshot-form"><label>Назва знімка<input name="label" value="Хвиля ${fmt(state.profile.wave)}" maxlength="100" required></label><p class="muted">Зберігаємо рівні, promotions, DH та копію обраного пресету.</p><div class="dialog-actions"><button class="button primary">${icon('save')} Зберегти</button></div></form>`);return;
  }
  if(name==='delete-snapshot'){if(!confirm('Видалити цей знімок?'))return;state.snapshots=state.snapshots.filter(s=>s.id!==id);persist();render();return;}
  if(name==='export')return exportState();
  if(name==='export-corrupt')return download(corrupt,'gc-planner-recovery.json');
  if(name==='clear-corrupt'){if(!confirm('Замінити пошкоджене збереження поточним профілем? Спочатку завантажте оригінал.'))return;corrupt=null;persist();render();return;}
  if(name==='demo'){demo=!demo;page='dashboard';location.hash='dashboard';render();return;}
}
document.addEventListener('input',event=>{if(page==='admin')admin.input(event);});
document.addEventListener('click',event=>{
  const adminButton=event.target.closest('[data-admin-action]');if(adminButton){event.preventDefault();admin.click(adminButton).then(changed=>{if(changed)render();}).catch(err=>toast(err.message));return;}

  const button=event.target.closest('[data-action],[data-view],[data-filter],[data-variant]');
  if(!button)return;
  if(button.dataset.action)action(button.dataset.action,button).catch(err=>toast(err.message));
  if(button.dataset.view){view=button.dataset.view;render();}
  if(button.dataset.filter){filter=button.dataset.filter;render();}
  if(button.dataset.variant){captureDraft();draftKey=button.dataset.variant;render();}
});
document.addEventListener('submit',event=>{
  event.preventDefault();const f=event.target;if(f.id==='admin-form')return;const data=new FormData(f);
  try {
    if(f.id==='profile-form'){
      const p=clone(state.profile);p.name=String(data.get('name')).trim();p.wave=numberValue(data.get('wave'),{nullable:true,min:1});p.dh=numberValue(data.get('dh'),{max:99});
      for(const [key,value]of data){if(key.startsWith('level:'))p.levels[key.slice(6)]=numberValue(value,{nullable:true,max:levelLimit(unitById(catalog,key.slice(6)))});if(key.startsWith('promotion:')){if(value)p.promotions[key.slice(10)]=value;else delete p.promotions[key.slice(10)];}}
      validateProfile(p,catalog);state.profile=p;demo=false;
    } else if(f.id==='level-form')state.profile.levels[f.dataset.id]=numberValue(data.get('level'),{nullable:true,max:levelLimit(unitById(catalog,f.dataset.id))});
    else if(f.id==='entry-form'){
      const u=unitById(catalog,data.get('unit'));
      if(!u || !u.enabled)throw new Error('Оберіть доступного юніта з каталогу.');
      if(draft.variants[draftKey].some(e=>e.unitId===u.id))throw new Error('Цей базовий юніт уже є в наборі.');
      const entry={unitId:u.id,name:u.name,roleId:catalog.roles.find(r=>r.enabled)?.id,promotionId:null,mode:catalog.targetModes.find(m=>m.enabled && ['none','optional'].includes(m.id))?.id ?? 'none',value:null,priority:draft.variants[draftKey].length+1,notes:''};
      validateDeck([...draft.variants[draftKey],entry],catalog);
      draft.variants[draftKey].push(entry);
      $('#modal').close();render();return;
    } else if(f.id==='snapshot-form'){
      const label=data.get('label').trim();if(!label)throw new Error('Вкажіть назву знімка.');
      state.snapshots.push({id:crypto.randomUUID(),label,createdAt:new Date().toISOString(),profile:clone(state.profile),preset:clone(active()),catalog:clone(catalog)});
    } else return;
    const saved=persist();$('#modal').close();render();toast(saved?'Збережено у цьому браузері.':'Зміни в пам’яті. Зробіть резервну копію.');
  } catch(err){const error=f.querySelector('.form-error');if(error)error.textContent=err.message;else toast(err.message);}
});
document.addEventListener('change',async event=>{
  const el=event.target;
  try{
    if(page==='admin'){if(await admin.change(event))render();return;}
    if(el.id==='preset-select'){state.activePreset=el.value;persist();render();}
    if(el.id==='dh-select'){if(demo)demoDh=Number(el.value);else{state.profile.dh=Number(el.value);persist();}render();}
    if(el.id==='sort-select'){sort=el.value;render();}
    if(el.id==='compare-a'||el.id==='compare-b'){if(el.id==='compare-a')compareA=el.value;else compareB=el.value;render();}
    if(el.dataset.field==='mode'||el.dataset.field==='unitId'){captureDraft();render();}
    if(el.id==='import-file'){
      const file=el.files[0];if(!file)return;if(file.size>5*1024*1024)throw new Error('Файл перевищує 5 МБ.');
      let imported=JSON.parse(await file.text());if(imported.schemaVersion===1)imported=migrateV1(imported,defaultCatalog);validateState(imported,builtins);if(!imported.catalog)throw new Error('У файлі v2 немає каталогу.');
      showDialog('Відновити резервну копію?',`<p>Профіль: <b>${escape(imported.profile.name)}</b><br>Хвиля: ${fmt(imported.profile.wave)}<br>Знімків: ${imported.snapshots.length}<br>Власних пресетів: ${imported.customPresets.length}</p><p class="muted">Поточні дані буде замінено. Завантажте їх копію перед відновленням.</p><div class="dialog-actions"><button class="button secondary" data-action="export">Зберегти поточну копію</button><button class="button primary" id="confirm-import">Відновити</button></div>`);
      $('#confirm-import').onclick=()=>{state=clone(imported);catalog=state.catalog;units=catalog.units;admin.discard();corrupt=null;demo=false;draft=null;const saved=persist();$('#modal').close();render();toast(saved?'Резервну копію відновлено.':'Дані відкриті, але локальне збереження недоступне.');};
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
  const next=location.hash.slice(1);if(!['dashboard','presets','history','sources','data','admin'].includes(next))return;
  if(page==='admin'&&admin.hasChanges()&&next!=='admin'){if(!confirm('Залишити адмінпанель без збереження?')){location.hash='admin';return;}admin.discard();}
  if(page==='presets'&&draft&&next!=='presets'){if(!confirm('Залишити редактор без збереження?')){location.hash='presets';return;}draft=null;}
  page=next;render();window.scrollTo(0,0);
});
window.addEventListener('beforeunload',e=>{if(draft||admin?.hasChanges()||storageError){e.preventDefault();e.returnValue='';}});
// Refresh other tabs; never silently overwrite an unsaved editor or an open form.
window.addEventListener('storage',e=>{
  if(e.key!==KEY||!e.newValue)return;
  if(draft||admin?.hasChanges()||$('#modal').open){toast('Дані змінено в іншій вкладці. Закінчіть редагування або перезавантажте сторінку.');return;}
  try{state=validateState(JSON.parse(e.newValue),builtins);catalog=state.catalog;units=catalog.units;admin.discard();render();toast('Оновлено дані з іншої вкладки.');}catch{toast('Інша вкладка записала несумісні дані. Експортуйте свою копію.');}
});
async function init(){
  const get=async name=>{const r=await fetch(`./data/${name}.json`);if(!r.ok)throw new Error(`Не завантажено ${name}.json`);return r.json();};
  const [p,c,s]=await Promise.all([get('presets'),get('catalog'),get('sources')]);builtins=p.presets;defaultCatalog=validateCatalog(c);catalog=clone(c);units=catalog.units;sources=s;builtins.forEach(p=>validatePreset(p,catalog));state=initialState(catalog);
  admin=createAdmin({getCatalog:()=>catalog,escape,icon,download,toast,onSave:async c=>{const candidate={...state,catalog:c,updatedAt:new Date().toISOString()};validateState(candidate,builtins);if(corrupt!==null)throw new Error('Спочатку збережіть пошкоджений оригінал у розділі «Дані».');localStorage.setItem(KEY,JSON.stringify(candidate));state=candidate;catalog=c;units=c.units;storageError='';}});
  try{
    const raw=localStorage.getItem(KEY);
    if(raw){try{let loaded=JSON.parse(raw);if(loaded.schemaVersion===1){loaded=migrateV1(loaded,defaultCatalog);validateState(loaded,builtins);localStorage.setItem(KEY+':backup-v1',raw);localStorage.setItem(KEY,JSON.stringify(loaded));}state=validateState(loaded,builtins);if(!state.catalog)throw new Error('Відсутній каталог');catalog=state.catalog;units=catalog.units;}catch{corrupt=raw;storageError='Попередні дані не пройшли перевірку. Оригінал збережено; завантажте його в розділі «Дані».';}}
    else demo=true;
  }catch{storageError='Браузер заборонив localStorage. Зміни залишаться в пам’яті до закриття сторінки; експортуйте їх.';}
  const hash=location.hash.slice(1);if(['dashboard','presets','history','sources','data','admin'].includes(hash))page=hash;
  render();
}
init().catch(err=>{$('#app').innerHTML=`<div class="loading"><strong>Не вдалося завантажити GC Planner</strong><span>${escape(err.message)}</span><p>Запустіть сайт через HTTP-сервер (npm run dev) або перезавантажте сторінку.</p></div>`;});
