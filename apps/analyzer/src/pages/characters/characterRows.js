import { filterAggregatedData } from '../../utils/aggregation/filterAggregated.js';
import { tierMatchCount, isProvisionalTier, fadesThinSamples } from '../../utils/performanceTier.js';
import { POSITION_NAMES } from '../../utils/positions.js';
import { slugifyCharacterName } from '../../utils/characterSlug.js';

/**
 * The Characters page's data: its columns, its URL params, and the rows for a
 * choice of positions. No React, so a verifier can import it.
 */

const fmtInt = v => Math.round(v || 0).toLocaleString('en-US');
const fmtPct = v => `${Math.round(v || 0)}%`;
const fmtTime = v => { const s = Math.round(v || 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/**
 * The stat columns, in table order. `key` is what the URL's `sort` says, so it
 * is part of every shared link and must not be renamed. `dir` is which way is
 * better (1 higher, -1 lower, 0 neither: raw counts and time, which never take
 * a rank colour).
 *
 * WIN % IS LAST ON PURPOSE, and never a default phone column. One character's
 * win % mostly reflects the team around it, so it says little about the
 * character; the league wants it last for characters and builds, and leading
 * only on team views ("Settled on the demo" in the redesign plan).
 */
export const CHAR_STATS = [
  { key: 'matches', label: 'Matches', short: 'Games', get: r => tierMatchCount(r), fmt: v => v, dir: 0 },
  { key: 'dmg', label: 'Avg damage', short: 'Dmg', get: r => r.avgDamage || 0, fmt: fmtInt, dir: 1 },
  { key: 'dps', label: 'Dmg / sec', short: 'DPS', get: r => r.dps || 0, fmt: fmtInt, dir: 1 },
  { key: 'eff', label: 'Efficiency', short: 'Eff', get: r => r.efficiency || 0, fmt: v => `${v.toFixed(2)}×`, dir: 1 },
  { key: 'surv', label: 'Survival', short: 'Surv', get: r => r.survivalRate || 0, fmt: fmtPct, dir: 1 },
  { key: 'taken', label: 'Avg taken', short: 'Taken', get: r => r.avgTaken || 0, fmt: fmtInt, dir: -1 },
  { key: 'time', label: 'Battle time', short: 'Time', get: r => r.avgBattleTime || 0, fmt: fmtTime, dir: 0 },
  { key: 'win', label: 'Win %', short: 'Win', get: r => r.winRate || 0, fmt: fmtPct, dir: 1 },
];
export const statByKey = key => CHAR_STATS.find(s => s.key === key) || null;

const fmt1 = v => (Math.round((v || 0) * 10) / 10).toFixed(1);
const fmt2 = v => (Math.round((v || 0) * 100) / 100).toFixed(2);
const hitPct = v => (v === null || v === undefined ? null : v);
const share = (r, test) => { const ms = r.matches || []; return ms.length ? 100 * ms.filter(test).length / ms.length : 0; };

/**
 * Every column the Stats view can show (2026-12-09, the plan's "Filtering and
 * columns"), in groups for the Columns menu: CHAR_STATS (the default set,
 * "Standard") and the averages each row already carries. Keys are in shared
 * links (`cols`, `sort`): do not rename them. Win % stays last.
 */
export const COLUMN_GROUPS = ['Combat', 'Moves', 'Attack', 'Defense', 'Mechanics', 'Build'];
export const CHAR_COLUMNS = [
  ...CHAR_STATS.filter(s => s.key !== 'win').map(s => ({ ...s, group: 'Combat' })),
  { key: 'kos', label: 'KOs', short: 'KOs', group: 'Combat', get: r => r.avgKills || 0, fmt: fmt2, dir: 1, title: 'Opponents knocked out a match' },
  { key: 'hp', label: 'HP kept', short: 'HP', group: 'Combat', get: r => (r.avgHPGaugeValueMax ? 100 * (r.avgHealth || 0) / r.avgHPGaugeValueMax : 0), fmt: fmtPct, dir: 1, title: 'HP left at the end of a match, of its maximum' },
  { key: 'combo', label: 'Best combo', short: 'Combo', group: 'Combat', get: r => r.avgMaxComboDamage || 0, fmt: fmtInt, dir: 1, title: 'Its biggest combo a match, in damage' },
  { key: 'supers', label: 'Supers', short: 'Sup', group: 'Moves', get: r => r.avgSpecial || 0, fmt: fmt1, dir: 0, title: 'Super 1 and 2 thrown a match' },
  { key: 's1hit', label: 'Super 1 hit %', short: 'S1 %', group: 'Moves', get: r => hitPct(r.s1HitRateOverall), fmt: fmtPct, dir: 1 },
  { key: 's2hit', label: 'Super 2 hit %', short: 'S2 %', group: 'Moves', get: r => hitPct(r.s2HitRateOverall), fmt: fmtPct, dir: 1 },
  { key: 'ults', label: 'Ultimates', short: 'Ults', group: 'Moves', get: r => r.avgUltimates || 0, fmt: fmt2, dir: 0, title: 'Ultimates thrown a match' },
  { key: 'ulthit', label: 'Ultimate hit %', short: 'Ult %', group: 'Moves', get: r => hitPct(r.ultHitRateOverall), fmt: fmtPct, dir: 1 },
  { key: 'kib', label: 'Ki blasts', short: 'Ki bl', group: 'Moves', get: r => r.avgEnergyBlasts || 0, fmt: fmt1, dir: 0, title: 'Ki blasts fired a match' },
  { key: 'skills', label: 'Skills', short: 'Skills', group: 'Moves', get: r => r.avgSkills || 0, fmt: fmt2, dir: 0, title: 'Skills used a match' },
  { key: 'throws', label: 'Throws', short: 'Throws', group: 'Attack', get: r => r.avgThrows || 0, fmt: fmt2, dir: 0 },
  { key: 'spark', label: 'Sparking', short: 'Spark', group: 'Attack', get: r => r.avgSparking || 0, fmt: fmt2, dir: 0, title: 'Times it went into Sparking a match' },
  { key: 'light', label: 'Lightning attacks', short: 'Light', group: 'Attack', get: r => r.avgLightningAttacks || 0, fmt: fmt2, dir: 0 },
  { key: 'vanish', label: 'Vanishing attacks', short: 'Vanish', group: 'Attack', get: r => r.avgVanishingAttacks || 0, fmt: fmt2, dir: 0 },
  { key: 'homing', label: 'Dragon homing', short: 'Homing', group: 'Attack', get: r => r.avgDragonHoming || 0, fmt: fmt2, dir: 0 },
  { key: 'guards', label: 'Guards', short: 'Guards', group: 'Defense', get: r => r.avgGuards || 0, fmt: fmt1, dir: 0 },
  { key: 'zc', label: 'Z-counters', short: 'Z-c', group: 'Defense', get: r => r.avgZCounters || 0, fmt: fmt2, dir: 0 },
  { key: 'sc', label: 'Super counters', short: 'S-c', group: 'Defense', get: r => r.avgSuperCounters || 0, fmt: fmt2, dir: 0 },
  { key: 'rc', label: 'Revenge counters', short: 'Rev', group: 'Defense', get: r => r.avgRevengeCounters || 0, fmt: fmt2, dir: 0 },
  { key: 'tags', label: 'Tags', short: 'Tags', group: 'Defense', get: r => r.avgTags || 0, fmt: fmt2, dir: 0, title: 'Times tagged out a match' },
  { key: 'charges', label: 'Ki charges', short: 'Charge', group: 'Mechanics', get: r => r.avgCharges || 0, fmt: fmt1, dir: 0 },
  { key: 'speed', label: 'Speed impacts', short: 'Speed', group: 'Mechanics', get: r => r.avgSpeedImpacts || 0, fmt: fmt2, dir: 0 },
  { key: 'speedwin', label: 'Speed impact win %', short: 'Spd W%', group: 'Mechanics', get: r => (r.totalSpeedImpacts ? r.speedImpactWinRate : null), fmt: fmtPct, dir: 1 },
  { key: 'dash', label: 'Dragon dash', short: 'Dash', group: 'Mechanics', get: r => r.avgDragonDashMileage || 0, fmt: fmtInt, dir: 0, title: 'Dragon dash distance a match' },
  { key: 'cost', label: 'Capsule cost', short: 'Cost', group: 'Build', get: r => r.avgCapsuleCost || 0, fmt: fmt1, dir: 0, title: 'Its builds\' capsule cost, on average' },
  { key: 'trans', label: 'Transformed', short: 'Trans', group: 'Build', get: r => share(r, m => (m.formChangeCount || 0) > 0), fmt: fmtPct, dir: 0, title: 'Share of its matches it changed form in' },
  { key: 'elites', label: 'Elites', short: 'Elites', group: 'Build', get: r => (r.matches || []).filter(m => (m.damageDone || 0) >= 100000).length, fmt: v => v, dir: 1, title: 'Matches with 100,000 damage or more' },
  { ...CHAR_STATS.find(s => s.key === 'win'), group: 'Build' },
];
export const columnByKey = key => CHAR_COLUMNS.find(s => s.key === key) || null;
export const DEFAULT_COLUMNS = CHAR_STATS.map(s => s.key);
/** The Columns menu's presets: the default set, each group alone, everything. */
export const COLUMN_PRESETS = [
  { label: 'Standard', keys: DEFAULT_COLUMNS },
  ...COLUMN_GROUPS.map(g => ({ label: g, keys: CHAR_COLUMNS.filter(c => c.group === g).map(c => c.key) })),
  { label: 'Everything', keys: CHAR_COLUMNS.map(c => c.key) },
];

/**
 * The picked columns from `cols` (in the link, so a shared link shows the same
 * columns), in the catalogue's order; the defaults when none are valid.
 */
export function readColumns(params, catalogue = CHAR_COLUMNS, defaults = DEFAULT_COLUMNS) {
  const want = new Set((params.get('cols') || '').split(',').map(s => s.trim()).filter(Boolean));
  const keys = catalogue.filter(c => want.has(c.key)).map(c => c.key);
  return keys.length ? keys : defaults;
}
/** Writes the picked columns, dropping `cols` when they are the defaults. */
export function writeColumns(params, keys, catalogue = CHAR_COLUMNS, defaults = DEFAULT_COLUMNS) {
  const ordered = catalogue.filter(c => keys.includes(c.key)).map(c => c.key);
  if (!ordered.length || ordered.join(',') === defaults.join(',')) params.delete('cols'); else params.set('cols', ordered.join(','));
}

/** The stats a compact table shows before anyone picks (a phone the first two, a tablet all four): never win %. */
export const DEFAULT_PHONE_STATS = ['dmg', 'eff', 'dps', 'surv'];

// ---- URL params ----------------------------------------------------------------
// view=styles | tiers | (table), sort=<stat key | score | name>, dir=asc | (desc), pos=1,3,
// char=android-13,android-16 (name slugs, as the Performances view's Character chip).
// The Styles view's sort keys are its own (characters/styleRows.js STYLE_STATS).

const VIEWS = ['styles', 'tiers'];
export const readView = params => (VIEWS.includes(params.get('view')) ? params.get('view') : 'table');
/** The sort in the URL, if it is one of `stats`' keys (the view's columns), the score or the name. */
export function readSort(params, stats = CHAR_STATS) {
  const key = params.get('sort');
  const valid = key === 'name' || key === 'score' || stats.some(s => s.key === key);
  const sort = valid ? key : 'score';
  const dir = params.get('dir') === 'asc' ? 'asc' : params.get('dir') === 'desc' ? 'desc' : (sort === 'name' ? 'asc' : 'desc');
  return { sort, dir };
}
export function readPositions(params) {
  const raw = (params.get('pos') || '').split(',').map(s => s.trim()).filter(s => POSITION_NAMES[s]);
  const set = [...new Set(raw)].sort();
  return set.length === 3 ? [] : set; // all three = no filter
}
/** The picked characters' name slugs ([] = every character). */
export function readCharacters(params) {
  const raw = (params.get('char') || '').split(',').map(s => s.trim()).filter(Boolean);
  return [...new Set(raw)].sort();
}
/** A row's value in `char`. */
export const characterSlugOf = row => slugifyCharacterName(row.name);

/**
 * The rows for a set of positions ([] = all). Each character's matches are cut
 * to those positions and the leaderboard's own filter recomputes every stat and
 * score from what is left, so "Starter, Middle" pools exactly those matches.
 * Returned sorted by score, highest first.
 */
export function rowsForPositions(aggregated, positions, charMap) {
  if (!Array.isArray(aggregated) || !aggregated.length) return [];
  if (!positions.length) return filterAggregatedData(aggregated, { charMap });
  const want = new Set(positions.map(Number));
  const cut = aggregated
    .map(r => ({ ...r, matches: (r.matches || []).filter(m => want.has(Number(m.position))) }))
    .filter(r => r.matches.length);
  return filterAggregatedData(cut, { charMap });
}

/**
 * The legend line under a list of character rows. When every row is a thin
 * sample nothing is faded (fadesThinSamples), and the line says so instead.
 */
export function fadeLegend(rows) {
  if (rows.length && !fadesThinSamples(rows)) return 'Every character here has fewer than 5 matches, so none is faded.';
  const thin = rows.filter(isProvisionalTier).length;
  return `Faded = fewer than 5 matches${thin ? ` (${thin} here)` : ''}.`;
}

/** How many characters played each position at least once, for the chip's counts. */
export function positionCounts(aggregated) {
  const counts = { 1: 0, 2: 0, 3: 0 };
  for (const r of aggregated || []) {
    const seen = new Set((r.matches || []).map(m => Number(m.position)));
    for (const p of [1, 2, 3]) if (seen.has(p)) counts[p]++;
  }
  return counts;
}

/** Rows in the table's order: `sort` is a key of `stats` (the view's columns), the score or the name; ties go to the score. */
export function sortRows(rows, { sort, dir }, stats = CHAR_STATS) {
  const sign = dir === 'asc' ? 1 : -1;
  const stat = stats.find(s => s.key === sort) || null;
  const val = sort === 'score' ? r => r.combatPerformanceScore || 0 : stat ? stat.get : null;
  return [...rows].sort((a, b) => {
    if (sort === 'name') return sign * a.name.localeCompare(b.name);
    const va = val(a), vb = val(b);
    // A figure a row does not have (a hit rate with nothing thrown) goes last either way.
    if ((va === null || va === undefined) !== (vb === null || vb === undefined)) return va === null || va === undefined ? 1 : -1;
    return sign * ((va || 0) - (vb || 0)) || (b.combatPerformanceScore || 0) - (a.combatPerformanceScore || 0);
  });
}

/**
 * Where each value sits in its column, as the share of the pool it beats
 * (0..1) in the column's "better" direction. Ranks are coloured only at the
 * ends - the top and bottom fifth - so a pool under 5 gets no colour.
 *
 * A value the stat does not have for a row (null) is left out of the pool and
 * gets no place. Binary searches, since the Performances table's pool is every
 * character's every match (thousands of rows).
 */
export function placements(rows, stat) {
  if (!stat.dir) return () => null;
  const vals = rows.map(stat.get).filter(v => v !== null && v !== undefined).sort((a, b) => a - b);
  const n = vals.length;
  if (n < 5) return () => null;
  // The first index whose value is above v (orEqual) or at least v.
  const bound = (v, orEqual) => {
    let lo = 0, hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (vals[mid] < v || (orEqual && vals[mid] === v)) lo = mid + 1; else hi = mid;
    }
    return lo;
  };
  return v => {
    if (v === null || v === undefined) return null;
    const p = (bound(v, false) + bound(v, true) - 1) / 2 / (n - 1);
    return stat.dir > 0 ? p : 1 - p;
  };
}
