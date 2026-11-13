// Gold upgrade costs. Model and sources: docs/GOLD_COSTS.md.
// One upgrade from level L to L + 1 costs rate(L) * L gold; only the rate depends on the unit kind.
import { supportsLevel } from './catalog.js';

const HERO_KINDS = ['hero', 'leader', 'tower'];
const TA_FLAT_FROM = 586;

// Tiers are [firstLevel, rate], ascending; a tier lasts until the next one starts.
const steps = (count, size, rate) => Array.from({ length: count }, (_, i) => [Math.max(1, i * size), rate(i)]);
const HERO_TIERS = [...steps(10, 20, i => 250 * (i + 1)), [200, 3_000], [5_001, 4_000], [10_000, 5_000]];
const CASTLE_TIERS = steps(25, 9, i => 100 * (i + 1));

const taLowStep = level => Math.round((5 * level * level) / 3 + 25 * level);
const TA_LOW_TOTALS = [0, 0];
for (let level = 1; level < TA_FLAT_FROM; level++) TA_LOW_TOTALS.push(TA_LOW_TOTALS[level] + taLowStep(level));

const family = kind => kind === 'castle' ? 'castle' : kind === 'army' ? 'army' : HERO_KINDS.includes(kind) ? 'hero' : null;
const tiersFor = fam => fam === 'castle' ? CASTLE_TIERS : HERO_TIERS;
const validLevel = level => Number.isInteger(level) && level >= 1;
// Sum of the integers a .. b - 1.
const sumLevels = (a, b) => ((b - a) * (a + b - 1)) / 2;

/** Gold for one upgrade from `level` to `level + 1`; null when the kind has no gold model. */
export function stepGoldCost(level, kind = 'hero') {
  const fam = family(kind);
  if (!fam || !validLevel(level)) return null;
  if (fam === 'army') return level < TA_FLAT_FROM ? taLowStep(level) : 1_000 * level;
  const tiers = tiersFor(fam);
  let rate = tiers[0][1];
  for (const [from, tierRate] of tiers) { if (level < from) break; rate = tierRate; }
  return rate * level;
}

/** Gold spent on upgrades to bring a level-1 unit to `level` (purchase price not included). */
export function cumulativeGoldCost(level, kind = 'hero') {
  const fam = family(kind);
  if (!fam || !validLevel(level)) return null;
  if (fam === 'army') {
    if (level <= TA_FLAT_FROM) return TA_LOW_TOTALS[level];
    return TA_LOW_TOTALS[TA_FLAT_FROM] + 1_000 * sumLevels(TA_FLAT_FROM, level);
  }
  const tiers = tiersFor(fam);
  let total = 0;
  for (let i = 0; i < tiers.length; i++) {
    const [from, rate] = tiers[i];
    if (level <= from) break;
    const to = i + 1 < tiers.length ? Math.min(level, tiers[i + 1][0]) : level;
    total += rate * sumLevels(from, to);
  }
  return total;
}

/** Gold to upgrade from `fromLevel` to `toLevel`. Unknown levels stay null instead of a fake zero. */
export function rangeGoldCost(fromLevel, toLevel, kind = 'hero') {
  if (fromLevel == null || toLevel == null || !family(kind)) return null;
  const from = Math.max(1, Math.trunc(fromLevel));
  const to = Math.max(1, Math.trunc(toLevel));
  return to <= from ? 0 : cumulativeGoldCost(to, kind) - cumulativeGoldCost(from, kind);
}

/** True where the model rests on a single community source and was not checked in game. */
export function isLowLevelEstimate(level, kind = 'hero') {
  const fam = family(kind);
  return fam === 'castle' ? level < 216 : fam === 'army' ? level < TA_FLAT_FROM : false;
}

export function supportsGoldCost(unit) {
  return !!unit && supportsLevel(unit) && unit.currencyId === 'gold' && family(unit.kind) !== null;
}

/** Adds goldCost (gold to reach the row target; null when unknown or not a gold unit) to analysed preset rows. */
export function withGoldCosts(rows, catalog) {
  return rows.map(row => {
    const unit = catalog.units.find(u => u.id === row.unitId);
    const goldUnit = supportsGoldCost(unit) && (row.mode === 'ratio' || row.mode === 'fixed');
    const known = goldUnit && row.current !== null && row.target !== null;
    return { ...row, goldUnit, goldCost: known ? rangeGoldCost(row.current, row.target, unit.kind) : null,
      goldEstimate: known && row.target > row.current && isLowLevelEstimate(Math.max(1, row.current), unit.kind) };
  });
}

/** Total gold still missing for the preset. `complete` is false while any gold target lacks a level. */
export function goldSummary(rows) {
  const counted = rows.filter(r => r.goldUnit && !r.promotionMismatch && !r.targetAboveCap);
  return { total: counted.reduce((sum, r) => sum + (r.goldCost ?? 0), 0), units: counted.length,
    complete: counted.every(r => r.goldCost !== null), estimate: counted.some(r => r.goldEstimate) };
}
