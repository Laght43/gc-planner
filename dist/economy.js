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
    return { ...row, goldUnit, goldKind: goldUnit ? unit.kind : null, goldCost: known ? rangeGoldCost(row.current, row.target, unit.kind) : null,
      goldEstimate: known && row.target > row.current && isLowLevelEstimate(Math.max(1, row.current), unit.kind) };
  });
}

/** Total gold still missing for the preset. `complete` is false while any gold target lacks a level. */
export function goldSummary(rows) {
  const counted = rows.filter(r => r.goldUnit && !r.promotionMismatch && !r.targetAboveCap);
  return { total: counted.reduce((sum, r) => sum + (r.goldCost ?? 0), 0), units: counted.length,
    complete: counted.every(r => r.goldCost !== null), estimate: counted.some(r => r.goldEstimate) };
}

const GOLD_SUFFIXES = [
  [1e12, ['t', 'т', 'трлн', 'trn']],
  [1e9, ['b', 'bn', 'б', 'млрд']],
  [1e6, ['m', 'mil', 'mln', 'м', 'млн']],
  [1e3, ['k', 'к', 'тис']]
];
export const MAX_GOLD = 1e18;
/** Reads gold the way players write it: "350M", "1.2b", "1,5 млрд", "250 000". Empty input is null; nonsense is NaN. */
export function parseGold(input) {
  const text = String(input ?? '').trim().toLowerCase().replace(/[\s\u00a0\u202f_']/g, '').replace(/\.$/, '');
  if (!text) return null;
  const match = /^(\d+(?:[.,]\d+)*)([a-zа-яіїє]*)$/.exec(text);
  if (!match) return NaN;
  let digits = match[1];
  // "1,234,567" and "1.234.567" are grouped thousands; a single separator is a decimal point.
  if (/^\d{1,3}(?:[.,]\d{3}){2,}$/.test(digits) || (!match[2] && /^\d{1,3}[.,]\d{3}$/.test(digits))) digits = digits.replace(/[.,]/g, '');
  else if ((digits.match(/[.,]/g) ?? []).length > 1) return NaN;
  const scale = match[2] ? GOLD_SUFFIXES.find(([, names]) => names.includes(match[2]))?.[0] : 1;
  const value = Math.round(Number(digits.replace(',', '.')) * (scale ?? NaN));
  return Number.isFinite(value) && value >= 0 && value <= MAX_GOLD ? value : NaN;
}
/** Shortest exact text for an amount, e.g. 350000000 -> "350M"; falls back to plain digits. */
export function formatGold(value) {
  if (value === null || value === undefined) return '';
  for (const [scale, [name]] of GOLD_SUFFIXES) {
    const scaled = value / scale;
    if (scaled >= 1 && scaled < 1000 && Number.isInteger(Math.round(scaled * 1000)) && Math.abs(Math.round(scaled * 1000) / 1000 * scale - value) < 0.5) return `${Math.round(scaled * 1000) / 1000}${name.toUpperCase()}`;
  }
  return String(value);
}
/** Highest level between `from` and `to` that `gold` pays for. */
export function affordableLevel(from, to, kind, gold) {
  let low = Math.max(1, Math.trunc(from)), high = Math.max(low, Math.trunc(to));
  const start = low;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (rangeGoldCost(start, mid, kind) <= gold) low = mid; else high = mid - 1;
  }
  return low;
}
/**
 * Splits a gold budget across the open gold targets of a build.
 * 'gap' lifts the units furthest behind until they are level with the rest,
 * 'priority' follows the build order, 'cheapest' closes as many targets as possible.
 */
export function planBudget(rows, gold, strategy = 'gap') {
  const open = rows.filter(r => r.goldUnit && r.goldCost > 0 && !r.promotionMismatch && !r.targetAboveCap);
  const needed = open.reduce((sum, r) => sum + r.goldCost, 0);
  const budget = Number.isFinite(gold) && gold > 0 ? gold : 0;
  const levels = new Map(open.map(r => [r.unitId, Math.max(1, r.current)]));
  const costOf = (r, to) => rangeGoldCost(r.current, to, r.goldKind);
  const spentNow = () => open.reduce((sum, r) => sum + costOf(r, levels.get(r.unitId)), 0);
  const byGap = (a, b) => a.progress - b.progress || a.priority - b.priority;
  if (budget >= needed) for (const r of open) levels.set(r.unitId, r.target);
  else if (strategy === 'gap') {
    const levelAt = (r, share) => Math.max(Math.max(1, r.current), Math.min(r.target, Math.floor(share * r.target)));
    let low = 0, high = 1;
    for (let i = 0; i < 60; i++) {
      const mid = (low + high) / 2;
      if (open.reduce((sum, r) => sum + costOf(r, levelAt(r, mid)), 0) <= budget) low = mid; else high = mid;
    }
    for (const r of open) levels.set(r.unitId, levelAt(r, low));
    // Whole levels leave change; hand it to whoever is still furthest behind.
    let left = budget - spentNow();
    for (let guard = 0; guard < 100000; guard++) {
      const next = open.filter(r => levels.get(r.unitId) < r.target && stepGoldCost(levels.get(r.unitId), r.goldKind) <= left)
        .sort((a, b) => levels.get(a.unitId) / a.target - levels.get(b.unitId) / b.target || a.priority - b.priority)[0];
      if (!next) break;
      left -= stepGoldCost(levels.get(next.unitId), next.goldKind);
      levels.set(next.unitId, levels.get(next.unitId) + 1);
    }
  } else {
    let left = budget;
    for (const r of [...open].sort(strategy === 'cheapest' ? (a, b) => a.goldCost - b.goldCost || a.priority - b.priority : (a, b) => a.priority - b.priority)) {
      const to = affordableLevel(r.current, r.target, r.goldKind, left);
      levels.set(r.unitId, to);
      left -= costOf(r, to);
    }
  }
  const order = strategy === 'cheapest' ? (a, b) => a.goldCost - b.goldCost || a.priority - b.priority : strategy === 'priority' ? (a, b) => a.priority - b.priority : byGap;
  const items = [...open].sort(order).map(r => {
    const from = Math.max(1, r.current), to = levels.get(r.unitId);
    return { unitId: r.unitId, name: r.name, from: r.current, to, levels: to - from, target: r.target, cost: costOf(r, to), reachesTarget: to >= r.target };
  }).filter(item => item.levels > 0);
  const spent = items.reduce((sum, item) => sum + item.cost, 0);
  return { items, spent, left: budget - spent, budget, needed, covered: budget >= needed, units: open.length };
}
