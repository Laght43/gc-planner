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
