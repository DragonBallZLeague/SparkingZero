/**
 * The performance filters: which character performances count, on top of the
 * match scope (scopeModel.js). The match scope decides which matches load;
 * these keep or drop single performances inside them, so they change every
 * figure built from a character's matches (the Characters table, the Character
 * page, Meta, Performances, Home's boards).
 *
 * Each is a URL param with comma-separated values (OR within a filter, AND
 * between filters), the format the pages already used for theirs, so old links
 * keep their meaning: `for` and `vs` are team slugs, `pos` 1/2/3, `res`
 * won/lost, `ai` an AI strategy's slug.
 *
 * Played for and Opponent replaced the scope bar's Team chip (2026-12-09):
 * "Team" picked every match a team was in and counted both sides; Played for
 * counts only that team's side, Opponent only the side that faced it.
 *
 * A row's figures are recomputed from its kept matches by the leaderboard's
 * own filter (filterAggregatedData), as the Position chip always did.
 *
 * Pure, so verifiers can import it.
 */
import { teamByTag, teamBySlug } from '../utils/teams.js';
import { POSITION_NAMES } from '../utils/positions.js';
import { slugifyCharacterName } from '../utils/characterSlug.js';
import { transformCount } from '../utils/transformation.js';
import { isElite } from '../utils/elite.js';
import { filterAggregatedData } from '../utils/aggregation/filterAggregated.js';
import { tierMatchCount } from '../utils/performanceTier.js';

const slug = s => slugifyCharacterName(String(s || ''));
const teamSlug = tag => (tag ? teamByTag(tag).slug : '');

// Labels seen while counting, so a set filter keeps its name on pages that do
// not aggregate (the Teams and Matches lists).
const seen = new Map();
const remember = (key, v, l) => { if (v && l) seen.set(`${key}:${v}`, l); return l; };
const titleCase = v => String(v).split('-').map(w => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');

/**
 * The filters, in the panel's order. `of(m, ctx)` gives a match row's value
 * (a string), `label(v)` its name. `group` is the panel's heading.
 * `fixed` lists the values when they are known up front.
 */
export const ROW_DIMS = [
  { key: 'for', name: 'Played for', group: 'teams', all: 'Any team', search: true,
    of: m => teamSlug(m.team), label: v => teamBySlug(v, [])?.name || titleCase(v) },
  { key: 'vs', name: 'Opponent', group: 'teams', all: 'Any opponent', search: true,
    of: m => teamSlug(m.opponentTeam), label: v => teamBySlug(v, [])?.name || titleCase(v) },
  { key: 'pos', name: 'Position', group: 'performances', all: 'Any position', fixed: ['1', '2', '3'],
    of: m => String(m.position || ''), label: v => POSITION_NAMES[v] || v },
  { key: 'res', name: 'Result', group: 'performances', all: 'Won or lost', fixed: ['won', 'lost'],
    of: m => (m.won ? 'won' : 'lost'), label: v => (v === 'won' ? 'Won' : 'Lost') },
  { key: 'ai', name: 'AI strategy', group: 'performances', all: 'Any AI strategy', search: true,
    of: m => { const n = m.aiStrategy || 'Default'; remember('ai', slug(n), n); return slug(n); },
    label: v => seen.get(`ai:${v}`) || titleCase(v) },
  { key: 'btype', name: 'Build type', group: 'performances', all: 'Any build type',
    of: m => { const p = (m.buildComposition && m.buildComposition.primary) || 'No build'; remember('btype', slug(p), p); return slug(p); },
    label: v => seen.get(`btype:${v}`) || titleCase(v) },
  { key: 'map', name: 'Map', group: 'performances', all: 'Any map', search: true,
    of: (m, ctx) => { const n = (ctx.mapsMap && ctx.mapsMap[m.map]) || m.map || 'Unknown'; remember('map', slug(n), n); return slug(n); },
    label: v => seen.get(`map:${v}`) || titleCase(v) },
  { key: 'trans', name: 'Transformed', group: 'performances', all: 'Either', fixed: ['yes', 'no'],
    of: m => (transformCount(m) > 0 ? 'yes' : 'no'), label: v => (v === 'yes' ? 'Transformed or fused' : 'Did not transform') },
  { key: 'elite', name: 'Elite', group: 'performances', all: 'Any performance', fixed: ['yes', 'no'],
    of: m => (isElite(m.damageDone) ? 'yes' : 'no'), label: v => (v === 'yes' ? 'Elites (100k+ damage)' : 'Not an Elite') },
];
/**
 * Matches played (`min=5`, the league's ask, 2026-12-09): only characters with
 * at least that many matches, counted after the filters above, the way the
 * Characters table's Matches column counts them. A floor on characters, not a
 * performance filter, so it is kept apart from ROW_DIMS; one value, no OR.
 */
export const MIN_KEY = 'min';
export const MIN_STEPS = [3, 5, 10, 20, 50];
export const readMinMatches = params => { const n = parseInt(params.get(MIN_KEY), 10); return n > 1 ? n : 1; };
export const atLeastMatches = (rows, min) => (min > 1 && Array.isArray(rows) ? rows.filter(r => tierMatchCount(r) >= min) : rows);
/**
 * On Meta's AI strategies and Capsules the same floor counts each ROW's uses
 * (`r.matches`, every build run with it), shown as "Uses: 20+": a character
 * floor there kept a capsule used once by a character with 20+ matches, which
 * read as the filter failing (the league, 2026-12-09). Meta's Builds tab has
 * its own Uses chip, so the floor is not used there.
 */
export const atLeastUses = (rows, min) => (min > 1 && Array.isArray(rows) ? rows.filter(r => (r.matches || []).length >= min) : rows);

export const ROW_KEYS = [...ROW_DIMS.map(d => d.key), MIN_KEY];
export const rowDimByKey = key => ROW_DIMS.find(d => d.key === key);

const list = (params, key) => [...new Set((params.get(key) || '').split(',').map(s => s.trim()).filter(Boolean))];

/** URLSearchParams -> { key: values[] } for the set filters. A filter with every fixed value picked is off. */
export function parseRowFilters(params) {
  const out = {};
  for (const d of ROW_DIMS) {
    let vals = list(params, d.key);
    if (d.fixed) {
      vals = vals.filter(v => d.fixed.includes(v));
      if (vals.length === d.fixed.length) vals = [];
    }
    if (vals.length) out[d.key] = vals;
  }
  return out;
}

export const anyRowFilter = (filters, skip = []) => Object.keys(filters).some(k => !skip.includes(k));

/** Whether a match row passes every set filter but those in `skip`. */
export function rowPasses(m, filters, ctx = {}, skip = []) {
  for (const [key, vals] of Object.entries(filters)) {
    if (skip.includes(key) || !vals.length) continue;
    if (!vals.includes(rowDimByKey(key).of(m, ctx))) return false;
  }
  return true;
}

/**
 * The aggregated character rows with only the performances that pass, each
 * row's figures recomputed from them. Unchanged (same array) when nothing
 * applies, so the common case costs nothing.
 */
export function cutAggregated(rows, filters, { skip = [], charMap = {}, mapsMap = {} } = {}) {
  if (!Array.isArray(rows) || !anyRowFilter(filters, skip)) return rows;
  const ctx = { mapsMap };
  const cut = rows
    .map(r => ({ ...r, matches: (r.matches || []).filter(m => rowPasses(m, filters, ctx, skip)) }))
    .filter(r => r.matches.length);
  return filterAggregatedData(cut, { charMap, maxMatches: Infinity });
}

/**
 * Each value of one filter with how many performances it would keep, every
 * OTHER filter as it is now: the number beside an option.
 */
export function rowValueCounts(rows, filters, key, ctx = {}, skip = []) {
  const d = rowDimByKey(key);
  const counts = new Map();
  for (const r of rows || []) for (const m of r.matches || []) {
    if (!rowPasses(m, filters, ctx, [...skip, key])) continue;
    const v = d.of(m, ctx);
    if (v) counts.set(v, (counts.get(v) || 0) + 1);
  }
  return counts;
}

/** The options for one filter: fixed values in their order, the rest by name. */
export function rowOptions(rows, filters, key, ctx = {}, skip = []) {
  const d = rowDimByKey(key);
  const counts = rowValueCounts(rows, filters, key, ctx, skip);
  const picked = filters[key] || [];
  let vals;
  if (d.fixed) vals = d.fixed;
  else {
    // every value any row has (so a value the other filters empty stays, greyed)
    const all = new Set(picked);
    for (const r of rows || []) for (const m of r.matches || []) { const v = d.of(m, ctx); if (v) all.add(v); }
    vals = [...all].sort((a, b) => d.label(a).localeCompare(d.label(b), undefined, { numeric: true, sensitivity: 'base' }));
  }
  return vals.map(v => ({ v, l: d.label(v), n: counts.get(v) || 0 }));
}

/** A set filter in words, for page headers: "Played for Budokai, Anchor". */
export function describeRowFilters(filters) {
  return ROW_DIMS.filter(d => (filters[d.key] || []).length)
    .map(d => {
      const ls = filters[d.key].map(d.label).join(' or ');
      if (d.key === 'for') return `playing for ${ls}`;
      if (d.key === 'vs') return `against ${ls}`;
      return ls;
    }).join(', ');
}
