// One-off: turns a GC Planner v2 export into a v3 file that the app can restore.
//   node scripts/convert-v2-to-v3.mjs gc-planner-2026-12-22.json [output.json]
// The input file is never changed and an existing output file is never overwritten.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { prepareState } from '../dist/migrations.js';

/** Drops the embedded catalogs and, from snapshots only, gear and orbs. Everything else is kept as it is. */
export function convertV2(input) {
  if (input?.schemaVersion !== 2) throw new Error(`Expected a v2 export, got version ${input?.schemaVersion ?? 'unknown'}.`);
  const { catalog, ...state } = structuredClone(input);
  state.schemaVersion = 3;
  for (const snapshot of state.snapshots ?? []) {
    delete snapshot.catalog;
    delete snapshot.profile?.equipment;
    delete snapshot.profile?.orbs;
  }
  return state;
}

async function main([source, target = source?.replace(/(\.json)?$/i, '-v3.json')]) {
  if (!source) throw new Error('Usage: node scripts/convert-v2-to-v3.mjs <v2-export.json> [output.json]');
  const original = await readFile(source, 'utf8'), converted = convertV2(JSON.parse(original));
  const catalog = JSON.parse(await readFile(new URL('../dist/data/catalog.json', import.meta.url), 'utf8'));
  // The same check the app runs on restore: a file it would refuse is not written.
  const { state, notices } = prepareState(converted, catalog);
  const raw = JSON.stringify(converted);
  await writeFile(target, raw, { flag: 'wx' });
  console.log(`Saved ${target}: ${raw.length.toLocaleString('en')} characters.`);
  console.log(`Profile "${state.profile.name}", ${Object.keys(state.profile.levels).length} units, ${state.customPresets.length} builds, ${state.snapshots.length} snapshots.`);
  // Restoring keeps a copy of the save it replaces, and localStorage holds about 5.2 million characters.
  if (original.length > 2_600_000) console.log('The v2 save is too large to be backed up next to itself: keep this v2 file, clear the site data in the browser, then restore the v3 file.');
  for (const n of notices) console.log(`The app will skip: ${n.type} ${n.id}${n.unitId ? ` (${n.unitId})` : ''}: not in the current catalog.`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
