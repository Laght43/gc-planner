// boot.js: version, problem reports and the screen shown when the app does not start.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initialState } from '../dist/core.js';
import { serializeBackup } from '../dist/backups.js';
import { withApp } from './helpers/app-harness.mjs';

const unescape = html => html.replaceAll('&amp;', '&').replaceAll('&#39;', "'");
const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

test('the menu has a report link with version, language and browser, and nothing about the account', async () => {
  const state = initialState();
  Object.assign(state.profile, { name: 'SecretName', wave: 987654, levels: { thor: 4321 } });
  await withApp(serializeBackup(state), async app => {
    const menu = () => app.nodes['#app'].innerHTML.match(/<details class="menu">([\s\S]*?)<\/details>/)[1];
    const link = () => menu().match(/<a href="([^"]+)" target="_blank" rel="noopener noreferrer">/)[1];
    const report = () => new URL(unescape(link()));
    assert.match(menu(), /Report a problem/); assert.match(menu(), new RegExp(`class="menu-version">GC Planner v${version.replaceAll('.', '\\.')}`));
    assert.equal(report().origin + report().pathname, 'https://github.com/Laght43/gc-planner/issues/new');
    assert.deepEqual([...report().searchParams.keys()], ['body']);
    const body = report().searchParams.get('body');
    assert.ok(body.includes(`Version: ${version}`)); assert.match(body, /Language: en/); assert.match(body, /Browser: TestBrowser\/1 & "co"/);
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
