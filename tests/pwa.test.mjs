import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = new URL('../dist/', import.meta.url);
const read = path => readFile(new URL(path, dist), 'utf8');

test('the service worker precaches exactly the files that make up the app', async () => {
  const sw = await read('sw.js');
  const listed = [...sw.match(/const PRECACHE = \[([\s\S]*?)\];/)[1].matchAll(/'\.\/([^']*)'/g)].map(m => m[1]).filter(Boolean).sort();
  const files = (await readdir(dist, { recursive: true, withFileTypes: true })).filter(entry => entry.isFile())
    .map(entry => relative(fileURLToPath(dist), join(entry.parentPath ?? entry.path, entry.name)).split(sep).join('/')).filter(file => file !== 'sw.js').sort();
  assert.deepEqual(listed, files);
  assert.match(sw, /'\.\/', '\.\/index\.html'/); // the start URL itself is cached
});

test('the cache name follows the package version so a release replaces the old cache', async () => {
  const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(await read('sw.js'), new RegExp(`const CACHE = 'gc-planner-v${version.replaceAll('.', '\\.')}';`));
  assert.match(await read('boot.js'), new RegExp(`VERSION = '${version.replaceAll('.', '\\.')}';`)); // version shown in the interface and in reports
});

test('the manifest is linked and every icon it names exists', async () => {
  const manifest = JSON.parse(await read('manifest.webmanifest'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './'); assert.equal(manifest.scope, './'); // relative: works under a GitHub Pages sub-path
  assert.equal(manifest.icons.some(icon => icon.sizes === '512x512' && icon.purpose === 'maskable'), true);
  for (const icon of manifest.icons) {
    const bytes = await readFile(new URL(icon.src, dist));
    assert.equal(bytes.subarray(1, 4).toString(), 'PNG', icon.src);
    assert.equal(bytes.readUInt32BE(16), Number(icon.sizes.split('x')[0]), icon.src); // real pixel width
  }
  const html = await read('index.html');
  assert.match(html, /<link rel="manifest" href="\.\/manifest\.webmanifest">/);
  assert.match(html, /<link rel="apple-touch-icon" href="\.\/icons\/apple-touch-icon\.png">/);
  assert.doesNotMatch(html + await read('app.js'), /(?:src|href)="\/(?!\/)/); // no root-absolute URLs
});

// Runs sw.js with a scripted network and an in-memory cache.
async function worker(network) {
  const listeners = {}, stored = new Map(), added = [], fetched = [];
  const absolute = request => new URL(request.url ?? request, 'https://planner.example/gc/').href.replace(/[?#].*$/, '');
  const cache = { addAll: async list => { added.push(...list); }, put: async (request, response) => { stored.set(absolute(request), response); } };
  const scope = { location: { origin: 'https://planner.example' }, clients: { claim: async () => {} }, skipWaiting: async () => {}, addEventListener: (type, handler) => { listeners[type] = handler; } };
  const caches = { open: async () => cache, keys: async () => [], delete: async () => true, match: async request => stored.get(absolute(request)) };
  const FakeRequest = class { constructor(url, init) { Object.assign(this, { url }, init); } };
  const fetch = async (request, init) => { fetched.push({ url: request.url, cache: init?.cache }); return network(request); };
  new Function('self', 'caches', 'fetch', 'Request', await read('sw.js'))(scope, caches, fetch, FakeRequest);
  const run = async (type, event = {}) => { let result; listeners[type]({ ...event, waitUntil: p => { result = p; }, respondWith: p => { result = p; } }); const value = await result; await new Promise(r => setImmediate(r)); return value; };
  return { stored, added, fetched, install: () => run('install'), get: (path, mode = 'cors') => run('fetch', { request: { method: 'GET', mode, url: 'https://planner.example/gc/' + path } }) };
}

test('the worker checks every file with the server and still opens the app offline', async () => {
  let online = true;
  const sw = await worker(async request => { if (!online) throw new TypeError('offline'); return { ok: true, body: request.url, clone() { return this; } }; });
  await sw.install();
  assert.equal(sw.added.length > 20, true); assert.equal(sw.added.every(request => request.cache === 'reload'), true);
  await sw.get('', 'navigate'); await sw.get('index.html'); await sw.get('economy.js');
  assert.deepEqual(sw.fetched.map(f => f.cache), ['no-cache', 'no-cache', 'no-cache']);
  online = false;
  assert.equal((await sw.get('economy.js')).body, 'https://planner.example/gc/economy.js');
  assert.equal((await sw.get('?source=pwa', 'navigate')).body, 'https://planner.example/gc/');
  sw.stored.set('https://planner.example/gc/index.html', { body: 'shell' });
  assert.equal((await sw.get('some/old/address', 'navigate')).body, 'shell');
});
