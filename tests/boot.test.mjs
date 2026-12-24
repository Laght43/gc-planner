// boot.js: version, problem reports and the screen shown when the app does not start.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initialState } from '../dist/core.js';
import { serializeBackup } from '../dist/backups.js';
import { withApp, runBoot } from './helpers/app-harness.mjs';

const unescape = html => html.replaceAll('&amp;', '&').replaceAll('&#39;', "'");
const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

test('the menu has a report link with version, language and browser, and nothing about the account', async () => {
  const state = initialState();
  Object.assign(state.profile, { name: 'SecretName', wave: 987654, levels: { thor: 4321 } });
  await withApp(serializeBackup(state), async app => {
    const menu = () => app.nodes['#app'].innerHTML.match(/<details class="menu">([\s\S]*?)<\/details>/)[1];
    const link = () => menu().match(/<a href="([^"]+)" target="_blank" rel="noopener noreferrer">/)[1];
    const report = () => new URL(unescape(link()));
    assert.match(menu(), /Report a problem/); assert.match(menu(), new RegExp(`class="menu-version">GC Planner v${version.replaceAll('.', '\\.')} beta<`));
    assert.equal(report().origin + report().pathname, 'https://github.com/Laght43/gc-planner/issues/new');
    assert.deepEqual([...report().searchParams.keys()], ['body']);
    const body = report().searchParams.get('body');
    assert.ok(body.includes(`Version: ${version} beta`)); assert.match(body, /Language: en/); assert.match(body, /Browser: TestBrowser\/1 & "co"/);
    assert.doesNotMatch(body, /SecretName|987654|4321|planner\.example/);
    await app.click({ lang: 'uk' });
    assert.match(menu(), /Повідомити про помилку/); assert.match(report().searchParams.get('body'), /Мова: uk/);
  }, { navigator: { userAgent: 'TestBrowser/1 & "co"' } });
});

test('the report address is written in one place', async () => {
  const files = ['boot.js', 'app.js', 'i18n.js', 'index.html'];
  const found = await Promise.all(files.map(async name => (await readFile(new URL(`../dist/${name}`, import.meta.url), 'utf8')).split('gc-planner/issues').length - 1));
  assert.deepEqual(found, [1, 0, 0, 0]);
});

// A page with only what boot.js touches. `advance` runs the timers that are due by then.
async function withPage(run, { lang = null } = {}) {
  const names = ['window', 'document', 'setTimeout', 'clearTimeout'], saved = Object.fromEntries(names.map(k => [k, globalThis[k]]));
  const listeners = [], timers = new Map(), app = { innerHTML: 'Loading' };
  let reloads = 0, reload, nextTimer = 1;
  globalThis.document = { querySelector: selector => selector === '#app' ? app : selector === '#app > .loading' && app.innerHTML === 'Working' ? null : { addEventListener: (_type, handler) => { reload = handler; } } };
  globalThis.window = { navigator: { userAgent: 'TestBrowser', language: 'de-DE' }, location: { origin: 'https://planner.example', reload: () => reloads++ }, localStorage: { getItem: () => lang },
    addEventListener: (type, handler, capture = false) => listeners.push({ type, handler, capture }),
    removeEventListener: (type, handler, capture = false) => { const i = listeners.findIndex(l => l.type === type && l.handler === handler && l.capture === capture); if (i >= 0) listeners.splice(i, 1); } };
  globalThis.setTimeout = (handler, ms) => { timers.set(nextTimer, { handler, ms }); return nextTimer++; };
  globalThis.clearTimeout = id => timers.delete(id);
  try {
    runBoot();
    await run({ app, listeners, boot: globalThis.window.gcBoot, reloads: () => { reload(); return reloads; }, reloaded: () => reloads,
      // Errors of page elements reach window only in the capture phase.
      dispatch(type, event = {}) { for (const l of [...listeners]) if (l.type === type && (l.capture || !event.target?.tagName)) l.handler({ target: globalThis.window, ...event }); },
      advance(ms) { for (const [id, timer] of [...timers]) if (timer.ms <= ms) { timers.delete(id); timer.handler(); } } });
  } finally { Object.assign(globalThis, saved); for (const k of names) if (saved[k] === undefined) delete globalThis[k]; }
}
const failed = /Планер не відкрився[\s\S]*збережені дані не зачеплено[\s\S]*The planner did not open[\s\S]*saved data is not affected[\s\S]*id="boot-reload"/;

test('a missing file, a broken module, a rejected promise and a silent stall all show the failure screen', async () => {
  const causes = {
    'missing script': page => page.dispatch('error', { target: { tagName: 'SCRIPT' } }),
    'missing export': page => page.dispatch('error', { filename: 'https://planner.example/app.js', message: 'SyntaxError' }),
    'rejected promise': page => page.dispatch('unhandledrejection'),
    'nothing happens': page => page.advance(15000)
  };
  for (const [name, cause] of Object.entries(causes)) await withPage(page => {
    assert.equal(page.app.innerHTML, 'Loading', name);
    cause(page);
    assert.match(page.app.innerHTML, failed, name);
    assert.equal(page.reloads(), 1, name);
    const report = new URL(page.app.innerHTML.match(/<a href="([^"]+)" target="_blank" rel="noopener noreferrer">/)[1].replaceAll('&amp;', '&'));
    assert.match(report.searchParams.get('body'), /Мова: uk\nБраузер: TestBrowser/, name);
  }, { lang: 'uk' });
});

test('the reload button asks the server for the files again before reloading', () => withPage(async page => {
  const requested = [], entries = ['https://planner.example/economy.js', 'https://fonts.example/a.woff2'].map(name => ({ name }));
  Object.assign(globalThis.window, { performance: { getEntriesByType: () => entries }, fetch: async (url, init) => { requested.push([url, init.cache]); throw new TypeError('offline'); } });
  page.boot.fail();
  assert.equal(page.reloads(), 0); // still fetching
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(requested, [['https://planner.example/economy.js', 'reload']]);
  assert.equal(page.reloaded(), 1);
}));

test('fonts, icons, extensions and slow but working starts do not raise a false alarm', async () => {
  await withPage(page => {
    page.dispatch('error', { target: { tagName: 'LINK' } });
    page.dispatch('error', { filename: 'moz-extension://abc/content.js' });
    page.advance(14999);
    assert.equal(page.app.innerHTML, 'Loading');
    page.boot.started();
    // From here on the page belongs to the app, whatever goes wrong.
    page.dispatch('error', { target: { tagName: 'SCRIPT' } }); page.dispatch('unhandledrejection'); page.advance(60000); page.boot.fail();
    assert.equal(page.app.innerHTML, 'Loading');
    assert.deepEqual(page.listeners, []);
  });
});

test('a page that already shows an app is never covered, even if that app did not report its start', () => withPage(page => {
  page.app.innerHTML = 'Working'; // v0.3 app.js from a cache next to the new boot.js
  page.advance(15000);
  assert.equal(page.app.innerHTML, 'Working'); assert.deepEqual(page.listeners, []);
}));

test('the app switches the watcher off once it is on screen', async () => {
  await withApp(null, async app => {
    assert.equal(app.windowHandlers.error, undefined); assert.equal(app.windowHandlers.unhandledrejection, undefined);
    assert.equal(typeof app.windowHandlers.hashchange, 'function');
    globalThis.window.gcBoot.fail();
    assert.doesNotMatch(app.nodes['#app'].innerHTML, /boot-failed/);
  });
});

test('boot.js is a plain script placed before the app', async () => {
  const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
  assert.match(html, /<script src="\.\/boot\.js"><\/script>\s*<script type="module" src="\.\/app\.js"><\/script>/);
});
