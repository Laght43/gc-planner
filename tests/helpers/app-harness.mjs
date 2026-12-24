// Runs the real app module against a minimal DOM adapter: every handler the
// browser would call is reachable, while layout stays outside these tests.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SAVE_KEY } from '../../dist/save-store.js';

const bootScript = await readFile(new URL('../../dist/boot.js', import.meta.url), 'utf8');
/** Runs boot.js the way a plain <script> tag does, against the current globals. */
export const runBoot = () => new Function(bootScript)();

let sequence = 0;
export async function withApp(raw, run, { hash = '#dashboard', navigator = {}, stored = {} } = {}) {
  const keys = ['document', 'window', 'location', 'localStorage', 'fetch', 'confirm', 'FormData'];
  const saved = Object.fromEntries(keys.map(k => [k, globalThis[k]]));
  const storage = new Map([...(raw === null ? [] : [[SAVE_KEY, raw]]), ...Object.entries(stored)]), handlers = {}, windowHandlers = {}, timers = [];
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...args) => { const id = realSetTimeout(fn, ms, ...args); timers.push(id); return id; };
  const element = () => ({ innerHTML: '', textContent: '', open: false, classList: { add() {}, remove() {}, toggle() {} }, showModal() { this.open = true; }, close() { this.open = false; },
    listeners: {}, addEventListener(type, handler) { this.listeners[type] = handler; } });
  const nodes = Object.fromEntries(['#app', '#page-content', '#modal', '#toast', '.skip'].map(k => [k, element()]));
  let download;
  globalThis.document = { documentElement: { lang: 'en' }, title: '',
    querySelector: selector => nodes[selector] ?? null, querySelectorAll: () => [],
    addEventListener: (type, handler) => (handlers[type] ??= []).push(handler),
    createElement: () => ({ click() { download = saved.fetch(this.href).then(r => r.text()); } }) };
  globalThis.window = { addEventListener: (type, handler) => { windowHandlers[type] = handler; }, removeEventListener: type => { delete windowHandlers[type]; }, scrollTo() {}, navigator: { locks: { request: async (_name, _options, callback) => callback() }, ...navigator } };
  globalThis.location = { hash, origin: 'https://planner.example', pathname: '/gc/' };
  globalThis.confirm = () => true;
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  globalThis.fetch = async url => ({ ok: true, json: async () => JSON.parse(await readFile(new URL(`../../dist/${url.replace('./', '')}`, import.meta.url), 'utf8')) });
  const tick = () => new Promise(resolve => realSetTimeout(resolve, 10));
  const api = {
    storage, nodes, handlers, windowHandlers, tick,
    page: () => nodes['#page-content'].innerHTML, modal: () => nodes['#modal'].innerHTML, toast: () => nodes['#toast'].textContent,
    save: () => JSON.parse(storage.get(SAVE_KEY)),
    async click(dataset) {
      const button = { dataset };
      for (const handler of handlers.click ?? []) handler({ target: { closest: () => button }, preventDefault() {} });
      await tick();
    },
    async submit(id, fields = {}, dataset = {}) {
      globalThis.FormData = class { get(key) { return fields[key] ?? null; } };
      try { for (const handler of handlers.submit ?? []) await handler({ target: { id, dataset, querySelector: () => null }, preventDefault() {} }); }
      finally { globalThis.FormData = saved.FormData; }
      await tick();
    },
    /** Closes the dialog the way a browser does on Esc: no app code runs before the events. `fields` is the form left on screen. */
    async escape(fields = null) {
      const modal = nodes['#modal'];
      if (fields) { nodes['#wizard-form'] = {}; globalThis.FormData = class { get(key) { return fields[key] ?? null; } }; }
      try {
        let prevented = false; modal.listeners.cancel?.({ preventDefault() { prevented = true; } });
        if (!prevented) { modal.close(); modal.listeners.close?.(); }
      } finally { delete nodes['#wizard-form']; globalThis.FormData = saved.FormData; }
      await tick();
    },
    async change(target) { for (const handler of handlers.change ?? []) await handler({ target }); await tick(); return target; },
    edit(account, value, id) { return api.change({ dataset: { account, id }, value: String(value) }); },
    input(target) { for (const handler of handlers.input ?? []) handler({ target }); },
    async route(next) { globalThis.location.hash = '#' + next; windowHandlers.hashchange(); await tick(); },
    async downloaded(action) { download = undefined; await action(); assert(download, 'expected a file download'); return download; }
  };
  try {
    runBoot();
    await import(`../../dist/app.js?harness-${++sequence}`);
    for (let i = 0; i < 100 && !nodes['#page-content'].innerHTML; i++) await tick();
    assert.doesNotMatch(nodes['#app'].innerHTML, /Failed to load GC Planner/);
    await run(api);
  } finally {
    timers.forEach(clearTimeout); globalThis.setTimeout = realSetTimeout;
    for (const key of keys) if (saved[key] === undefined) delete globalThis[key]; else globalThis[key] = saved[key];
  }
}
