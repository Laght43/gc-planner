import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stepGoldCost, cumulativeGoldCost, rangeGoldCost, isLowLevelEstimate, supportsGoldCost, withGoldCosts, goldSummary, parseGold, formatGold, affordableLevel, planBudget } from '../dist/economy.js';
import { analyze, sortUpgrades, newProfile } from '../dist/core.js';
import { unitById } from '../dist/catalog.js';
const catalog = JSON.parse(await readFile(new URL('../dist/data/catalog.json', import.meta.url), 'utf8'));
const KINDS = ['hero', 'leader', 'tower', 'castle', 'army'];

test('step costs match the prices read in game by the project owner', () => {
  assert.equal(stepGoldCost(1_000, 'hero'), 3_000_000);
  assert.equal(stepGoldCost(5_000, 'hero'), 15_000_000);
  assert.equal(stepGoldCost(9_100, 'castle'), 22_750_000);
  assert.equal(stepGoldCost(20_600, 'army'), 20_600_000);
});

test('hero tiers change at the documented levels', () => {
  assert.deepEqual([1, 19, 20, 199, 200].map(l => stepGoldCost(l, 'hero')), [250, 4_750, 10_000, 497_500, 600_000]);
  assert.equal(stepGoldCost(5_001, 'hero'), 20_004_000);
  assert.equal(stepGoldCost(9_999, 'hero'), 39_996_000);
  assert.equal(stepGoldCost(10_000, 'hero'), 50_000_000);
  assert.equal(stepGoldCost(300, 'leader'), stepGoldCost(300, 'tower'));
});

test('castle and town archer low-level curves join the flat rate without a jump', () => {
  assert.deepEqual([1, 8, 9, 215, 216].map(l => stepGoldCost(l, 'castle')), [100, 800, 1_800, 516_000, 540_000]);
  assert.equal(stepGoldCost(585, 'army'), 585_000);
  assert.equal(stepGoldCost(586, 'army'), 586_000);
  assert.equal(isLowLevelEstimate(215, 'castle'), true);
  assert.equal(isLowLevelEstimate(216, 'castle'), false);
  assert.equal(isLowLevelEstimate(585, 'army'), true);
  assert.equal(isLowLevelEstimate(50, 'hero'), false);
});

test('cumulative cost equals the sum of every step up to level 20 000', () => {
  for (const kind of KINDS) {
    let total = 0;
    for (let level = 1; level <= 20_000; level++) {
      assert.equal(cumulativeGoldCost(level, kind), total, `${kind} total at ${level}`);
      total += stepGoldCost(level, kind);
    }
  }
  assert.equal(cumulativeGoldCost(20, 'hero'), 47_500);
});

test('long-run totals agree with the community approximations', () => {
  const near = (actual, expected) => assert.ok(Math.abs(actual / expected - 1) < 0.002, `${actual} vs ${expected}`);
  near(cumulativeGoldCost(10_000, 'hero'), 187_500_000_000);
  near(cumulativeGoldCost(10_000, 'castle'), 1_250 * 10_000 ** 2);
  near(cumulativeGoldCost(10_000, 'army'), 500 * 10_000 ** 2);
});

test('range cost is the difference of totals and never fakes missing data', () => {
  assert.equal(rangeGoldCost(5_000, 5_002, 'hero'), 15_000_000 + 20_004_000);
  assert.equal(rangeGoldCost(300, 300, 'hero'), 0);
  assert.equal(rangeGoldCost(300, 200, 'hero'), 0);
  assert.equal(rangeGoldCost(0, 2, 'hero'), 250);
  assert.equal(rangeGoldCost(null, 500, 'hero'), null);
  assert.equal(rangeGoldCost(500, null, 'hero'), null);
  assert.equal(rangeGoldCost(1, 500, 'treasure'), null);
  assert.equal(stepGoldCost(0, 'hero'), null);
  assert.equal(stepGoldCost(1.5, 'hero'), null);
});

test('only gold-upgraded levelled units get a gold cost', () => {
  for (const id of ['castle', 'town-archers', 'archer', 'thor', 'lightning-tower']) assert.equal(supportsGoldCost(unitById(catalog, id)), true, id);
  assert.equal(catalog.units.filter(u => u.currencyId !== 'gold').some(supportsGoldCost), false);
  assert.equal(catalog.units.filter(u => ['treasure', 'building', 'altar', 'castle-part'].includes(u.kind)).some(supportsGoldCost), false);
  assert.equal(supportsGoldCost(undefined), false);
});

const entry = (unitId, value, mode = 'ratio', priority = 1) => ({ unitId, name: unitId, roleId: 'dps', promotionId: null, mode, value, priority, notes: '' });
const presetOf = rows => ({ id: 'p', name: 'P', version: '1.0.0', description: '', status: 'custom', updated: '2026-11-11', sourceIds: [], changelog: [], variants: { general: rows } });
const goldRows = (rows, wave, levels) => withGoldCosts(analyze(presetOf(rows), { ...newProfile(), wave, levels }, null, catalog).rows, catalog);

test('preset rows get the gold needed to reach their targets', () => {
  const rows = goldRows([entry('castle', .5), entry('town-archers', 1), entry('thor', .05), entry('archer', .01), entry('gold-castle', 10, 'fixed')],
    10_000, { castle: 4_999, 'town-archers': 10_000, thor: 498, archer: 100, 'gold-castle': 1 });
  const by = Object.fromEntries(rows.map(r => [r.unitId, r]));
  assert.equal(by.castle.goldCost, 2_500 * 4_999);
  assert.equal(by['town-archers'].goldCost, 0);
  assert.equal(by.thor.goldCost, 3_000 * (498 + 499));
  assert.equal(by.archer.goldCost, 0);
  assert.equal(by['gold-castle'].goldUnit, false);
  assert.equal(by['gold-castle'].goldCost, null);
  assert.deepEqual(goldSummary(rows), { total: 2_500 * 4_999 + 3_000 * 997, units: 4, complete: true, estimate: false });
  assert.deepEqual(sortUpgrades(rows, 'gold').map(r => r.unitId), ['thor', 'castle', 'gold-castle']);
});

test('a missing level hides the gold total, and low castle levels are marked as estimates', () => {
  const missing = goldRows([entry('thor', .05), entry('zeus', .05)], 10_000, { thor: 400 });
  assert.equal(missing[1].goldCost, null);
  assert.equal(goldSummary(missing).complete, false);
  const low = goldRows([entry('castle', 300, 'fixed')], null, { castle: 100 });
  assert.equal(low[0].goldEstimate, true);
  assert.equal(goldSummary(low).estimate, true);
  assert.equal(goldSummary(goldRows([entry('zeus', null, 'none')], 100, { zeus: 5 })).units, 0);
});

test('gold is read the way players write it', () => {
  for (const [text, value] of [['350M', 350e6], ['1.2b', 1.2e9], ['1,5 млрд', 1.5e9], ['250 000', 250000], ['250\u00a0000', 250000], ['45,88 млрд', 45.88e9],
    ['1,234,567', 1234567], ['12,500', 12500], ['12.5k', 12500], ['3т', 3e12], ['2 трлн', 2e12], ['750 тис', 750000], ['0', 0], ['7', 7], ['1.5', 2]])
    assert.equal(parseGold(text), value, text);
  for (const empty of ['', '   ', null, undefined]) assert.equal(parseGold(empty), null);
  for (const bad of ['abc', '12x', '-5', '1.2.3k', '5 gold bars', '1e9', '9'.repeat(30)]) assert.equal(Number.isNaN(parseGold(bad)), true, bad);
  for (const value of [350e6, 1.2e9, 1.5e9, 250000, 12500, 7, 0, 1234567, 45.88e9, 3e12]) assert.equal(parseGold(formatGold(value)), value, String(value));
  assert.equal(formatGold(350e6), '350M'); assert.equal(formatGold(1234567), '1234567'); assert.equal(formatGold(null), '');
});

test('affordableLevel finds the last level a budget pays for', () => {
  assert.equal(affordableLevel(1000, 2000, 'hero', 0), 1000);
  assert.equal(affordableLevel(1000, 2000, 'hero', 3_000_000 - 1), 1000);
  assert.equal(affordableLevel(1000, 2000, 'hero', 3_000_000), 1001);
  assert.equal(affordableLevel(1000, 2000, 'hero', rangeGoldCost(1000, 1500, 'hero')), 1500);
  assert.equal(affordableLevel(1000, 2000, 'hero', 1e15), 2000);
});

const budgetRows = () => goldRows([entry('castle', 6000, 'fixed', 1), entry('thor', 6000, 'fixed', 2), entry('zeus', 4200, 'fixed', 3), entry('archer', 3600, 'fixed', 4), entry('white-mage', 21, 'fixed', 5), entry('worm', 0.02, 'ratio', 6)],
  120_000, { castle: 5700, thor: 5100, zeus: 3550, archer: 3780, 'white-mage': 5 });

test('a budget plan never overspends and reports what is left', () => {
  const rows = budgetRows();
  const needed = rangeGoldCost(5700, 6000, 'castle') + rangeGoldCost(5100, 6000, 'hero') + rangeGoldCost(3550, 4200, 'hero');
  for (const strategy of ['gap', 'priority', 'cheapest']) for (const gold of [0, 1, 5e6, 123_456_789, 2e9, needed - 1, needed, needed * 3]) {
    const plan = planBudget(rows, gold, strategy);
    assert.equal(plan.needed, needed);
    assert.equal(plan.units, 3); // crystals, reached targets and unknown levels are not gold work
    assert.equal(plan.spent + plan.left, gold, `${strategy} ${gold}`);
    assert.equal(plan.left >= 0, true, `${strategy} ${gold}`);
    assert.equal(plan.covered, gold >= needed);
    for (const item of plan.items) {
      const row = rows.find(r => r.unitId === item.unitId);
      assert.equal(item.to > item.from && item.to <= row.target, true);
      assert.equal(item.cost, rangeGoldCost(item.from, item.to, row.goldKind));
      assert.equal(item.reachesTarget, item.to === row.target);
    }
    // No affordable single step is left unused.
    const reached = Object.fromEntries(plan.items.map(i => [i.unitId, i.to]));
    if (strategy === 'gap') for (const row of rows.filter(r => r.goldUnit && r.goldCost > 0)) {
      const level = reached[row.unitId] ?? row.current;
      if (level < row.target) assert.equal(stepGoldCost(level, row.goldKind) > plan.left, true, `${row.unitId} ${gold}`);
    }
  }
  assert.deepEqual(planBudget(rows, needed, 'gap').items.map(i => [i.unitId, i.to]).sort(), [['castle', 6000], ['thor', 6000], ['zeus', 4200]]);
  assert.deepEqual(planBudget(rows, null).items, []);
});

test('each strategy spends the same gold differently', () => {
  const rows = budgetRows(), gold = 6e9;
  const by = strategy => Object.fromEntries(planBudget(rows, gold, strategy).items.map(i => [i.unitId, i]));
  // Priority: the castle is first in the build and is finished before anything else starts.
  const priority = by('priority');
  assert.equal(priority.castle.reachesTarget, true);
  assert.equal(Object.keys(priority).length <= 2, true);
  // Cheapest: the castle target costs least here, so it closes first as well; order is by cost.
  assert.deepEqual(planBudget(rows, gold, 'cheapest').items.map(i => i.unitId)[0], [...rows].filter(r => r.goldCost > 0).sort((a, b) => a.goldCost - b.goldCost)[0].unitId);
  // Gap: Zeus and Thor (both ~85%) are lifted together before the castle (95%) gets anything.
  const gap = by('gap');
  assert.equal(gap.castle, undefined);
  const share = id => gap[id].to / rows.find(r => r.unitId === id).target;
  assert.equal(Math.abs(share('thor') - share('zeus')) < 0.001, true);
  assert.equal(share('thor') < 0.95, true);
});
