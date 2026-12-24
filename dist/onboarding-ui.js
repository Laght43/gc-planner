import { ui } from './i18n.js';
import { unitById, minLevel, levelLimit } from './catalog.js';
import { numberValue } from './core.js';

// First-run wizard: profile -> owned units -> levels -> targets. Nothing is saved
// until the last step, so closing the dialog leaves the browser save untouched.
// A player who came with a build already has targets, so that step is left out.
// Closing the dialog only hides the wizard: until the page is reloaded it reopens
// on the same step with everything typed so far, including an unfinished step.
export const WIZARD_STEPS = ['profile', 'units', 'levels', 'targets'];

export function createOnboarding({ getCatalog, escape: esc, icon, avatar }) {
  let data = null, visible = false;
  const steps = () => data.hasBuild ? WIZARD_STEPS.filter(step => step !== 'targets') : WIZARD_STEPS;
  const index = () => steps().indexOf(data.step);
  const progress = () => `<div class="wizard-progress" role="progressbar" aria-valuemin="1" aria-valuemax="${steps().length}" aria-valuenow="${index() + 1}">${steps().map((_, i) => `<span class="${i <= index() ? 'done' : ''}"></span>`).join('')}</div>`;
  const actions = (primary, back = true) => `<p class="form-error" role="alert"></p><div class="dialog-actions">${back ? `<button type="button" class="button secondary" data-action="wizard-back">${ui().btnBack}</button>` : `<button type="button" class="button secondary" data-action="close-modal">${ui().btnCancel}</button>`}<button class="button primary" type="submit">${primary}</button></div>`;
  const levelIds = () => ['castle', 'town-archers', ...data.units];
  const hasLevels = () => levelIds().some(id => data.levels[id] > 0);
  // `typed` holds raw text of steps that were left without submitting them, valid or not.
  const fieldValue = (name, value) => data.typed[name] ?? value ?? '';
  const fieldNames = () => data.step === 'profile' ? ['name', 'wave'] : data.step === 'levels' ? levelIds().map(id => `level:${id}`) : [];
  const accepted = () => { for (const name of fieldNames()) delete data.typed[name]; };
  const canDerive = () => data.wave !== null && hasLevels();
  const levelField = (id, label, unit, lead = '') => `<label class="wizard-level">${lead}<span>${esc(label)}</span><input name="level:${esc(id)}" type="number" inputmode="numeric" min="${minLevel(unit)}" max="${levelLimit(unit)}" step="1" value="${esc(fieldValue(`level:${id}`, data.levels[id]))}" placeholder="${esc(ui().accountLevelPlaceholder)}"></label>`;

  function body() {
    const s = ui(), catalog = getCatalog();
    if (data.step === 'profile') return `<form id="wizard-form">${progress()}<p class="muted">${s.wizardProfileBody}</p>
      <div class="form-grid"><label>${s.fieldProfileName}<input name="name" value="${esc(fieldValue('name', data.name))}" maxlength="100" required autofocus></label>
      <label>${s.fieldCurrentWave}<input name="wave" type="number" inputmode="numeric" min="1" max="1000000000" step="1" value="${esc(fieldValue('wave', data.wave))}" placeholder="${esc(s.placeholderLater)}"></label></div>
      ${actions(`${s.btnNext} ${icon('arrow')}`, false)}</form>`;
    if (data.step === 'levels') return `<form id="wizard-form">${progress()}<p class="muted">${s.wizardLevelsBody}</p>
      <div class="wizard-levels">${['castle', 'town-archers'].map(id => { const unit = unitById(catalog, id); return unit ? levelField(id, unit.name, unit, avatar(unit)) : ''; }).join('')}
      ${data.units.map(id => { const unit = unitById(catalog, id); return unit ? levelField(id, unit.name, unit, avatar(unit)) : ''; }).join('')}</div>
      ${actions(data.hasBuild ? `${icon('check')} ${s.btnFinish}` : `${s.btnNext} ${icon('arrow')}`)}</form>`;
    const derive = canDerive();
    if (!derive && data.goal === 'account') data.goal = 'later';
    const choice = (value, title, text, extra = '', disabled = false) => `<label class="choice ${disabled ? 'disabled' : ''}"><input type="radio" name="goal" value="${value}" ${data.goal === value ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span><strong>${title}</strong><small>${text}</small>${extra}</span></label>`;
    return `<form id="wizard-form">${progress()}<p class="muted">${s.wizardTargetsBody}</p>
      <div class="choices">${choice('account', s.wizardGoalAccount, derive ? s.wizardGoalAccountText : s.wizardGoalAccountNeeds, '', !derive)}
      ${choice('import', s.wizardGoalImport, s.wizardGoalImportText, `<span class="choice-extra"><span class="button secondary file-button">${icon('upload')} ${s.btnChooseBuildFile}<input type="file" id="wizard-import" accept=".json,application/json"></span>${data.imported ? `<b class="accent-text">${esc(s.wizardImported(data.imported.name, data.imported.entries.length))}</b>` : ''}${data.importError ? `<b class="form-error">${esc(data.importError)}</b>` : ''}</span>`)}
      ${choice('later', s.wizardGoalLater, s.wizardGoalLaterText)}</div>
      ${actions(`${icon('check')} ${s.btnFinish}`)}</form>`;
  }
  return {
    isOpen: () => visible,
    /**
     * Starts the wizard or resumes it where it was closed.
     * units: preselected unit ids; hasBuild: targets already exist, so the wizard does not ask for them.
     */
    open(profile, { units = [], hasBuild = false } = {}) {
      data ??= { step: 'profile', name: profile.name, profileName: profile.name, wave: profile.wave ?? null, units: [], suggested: [], levels: {}, typed: {}, goal: 'account', imported: null, importError: '' };
      // Suggestions that appeared since the last time are added; the ones the player removed stay removed.
      data.units.push(...units.filter(id => !data.suggested.includes(id) && !data.units.includes(id)));
      data.suggested = [...units];
      // A name nobody typed follows the profile, whose default depends on the language.
      if (fieldValue('name', data.name) === data.profileName) { data.name = profile.name; delete data.typed.name; }
      data.profileName = profile.name;
      data.hasBuild = hasBuild;
      if (hasBuild && data.step === 'targets') data.step = 'levels';
      visible = true;
    },
    /** Keeps the visible step as it is on screen, without checking it. */
    keepForm(form) {
      for (const name of fieldNames()) { const value = form.get(name); if (value !== null) data.typed[name] = String(value); }
      if (data.step === 'targets') data.goal = form.get('goal') ?? data.goal;
    },
    keepUnits(ids) { data.units = [...ids]; },
    hide() { visible = false; },
    finish() { data = null; visible = false; },
    data: () => data,
    step: () => data?.step ?? null,
    title: () => `${ui().wizardTitle} · ${ui().wizardStep(index() + 1, steps().length)}`,
    progress, body,
    back() { if (data && index() > 0) data.step = steps()[index() - 1]; },
    setUnits(ids) { data.units = [...ids]; data.step = 'levels'; },
    setImported(build, error = '') { data.imported = build; data.importError = error; if (build) data.goal = 'import'; },
    /** Reads the current step's form. Returns true when the wizard is complete. Throws a message for the form. */
    submit(form) {
      const s = ui(), catalog = getCatalog();
      if (data.step === 'profile') {
        const name = String(form.get('name') ?? '').trim();
        if (!name) throw new Error(s.errProfileName);
        data.name = name.slice(0, 100);
        data.wave = numberValue(form.get('wave'), { nullable: true, min: 1 });
        accepted();
        data.step = 'units';
        return false;
      }
      if (data.step === 'levels') {
        for (const id of levelIds()) {
          const unit = unitById(catalog, id);
          if (unit) data.levels[id] = numberValue(form.get(`level:${id}`), { nullable: true, min: minLevel(unit), max: levelLimit(unit) });
        }
        accepted();
        if (data.hasBuild) return true;
        data.step = 'targets';
        return false;
      }
      const goal = form.get('goal') ?? data.goal;
      if (!['account', 'import', 'later'].includes(goal)) throw new Error(s.wizardPickGoal);
      if (goal === 'account' && !canDerive()) throw new Error(s.wizardGoalAccountNeeds);
      if (goal === 'import' && !data.imported) throw new Error(s.wizardImportFirst);
      data.goal = goal;
      return true;
    }
  };
}
