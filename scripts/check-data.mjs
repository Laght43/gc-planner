import { readFile } from 'node:fs/promises';
import { validateCatalog } from '../dist/catalog.js';
import { validatePreset } from '../dist/core.js';
const read = name => readFile(new URL(`../dist/data/${name}.json`, import.meta.url), 'utf8').then(JSON.parse);
const [{ presets }, sources, catalog] = await Promise.all([read('presets'), read('sources'), read('catalog')]);
validateCatalog(catalog);const units=catalog.units;
const assert = (test, message) => { if (!test) throw new Error(message); };
for (const [name, list] of [['presets', presets], ['sources', sources], ['units', units]])
  assert(new Set(list.map(x=>x.id)).size === list.length, `${name}: duplicate IDs`);
for (const source of sources) {
  assert(new URL(source.url).protocol === 'https:', `Invalid source URL ${source.id}`);
  assert(Number.isFinite(Date.parse(source.reviewed)), `Invalid review date ${source.id}`);
}
for (const preset of presets) {
  validatePreset(preset,catalog);
  assert(preset.sourceIds.length > 0, `${preset.id}: missing sources`);
  preset.sourceIds.forEach(id => assert(sources.some(s => s.id === id), `Unknown source: ${id}`));
  for (const rows of Object.values(preset.variants)) for (const row of rows)
    assert(units.some(u => u.id === row.unitId), `Unknown catalog unit: ${row.unitId}`);
}
console.log(`Validated ${presets.length} presets, ${units.length} units, ${sources.length} sources.`);
