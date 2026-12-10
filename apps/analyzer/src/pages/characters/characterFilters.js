/**
 * The Characters page's own filters (2026-12-09, the filters work): Tier,
 * Fighting style and Can transform, scope-bar chips under "This page". They
 * hide rows the way the Character filter does: colours, bars and place
 * numbers stay measured against the whole list, so a Z-only view still shows
 * where each Z character ranks.
 *
 *   tier=Z,S              the score's tier (tierForScore)
 *   style=melee,all-round the Overview's fighting style label(s): a character
 *                         with two labels passes on either; "All-Rounder" is
 *                         a character with none (fightingStyles)
 *   cantrans=yes|no       can transform or fuse (the reference, or did in scope)
 *
 * Pure apart from a cache, so verifiers can import it.
 */
import baseline from '../../config/style-baseline.json';
import { overviewFromMatches, placeOverview, fightingStyles, STYLES } from '../../utils/characterOverview.js';
import { tierForScore } from '../../utils/performanceTier.js';
import { TIERS, TIER_LABELS } from '../../utils/tierScale.js';
import { canTransformOrFuse, transformCount } from '../../utils/transformation.js';

export const ALL_ROUND = 'all-round';
export const CHAR_FILTER_KEYS = ['tier', 'style', 'cantrans'];

const list = (params, key) => [...new Set((params.get(key) || '').split(',').map(s => s.trim()).filter(Boolean))];

export const STYLE_OPTIONS = [...STYLES.map(s => ({ v: s.key, l: s.label })), { v: ALL_ROUND, l: 'All-Rounder' }];
export const styleLabel = v => (STYLE_OPTIONS.find(o => o.v === v) || {}).l || v;
export const tierLabel = v => `${v} tier`;

export function readCharFilters(params) {
  const tiers = list(params, 'tier').map(t => t.toUpperCase()).filter(t => TIERS.includes(t));
  const styles = list(params, 'style').filter(v => STYLE_OPTIONS.some(o => o.v === v));
  const ct = list(params, 'cantrans').filter(v => v === 'yes' || v === 'no');
  return {
    tiers: tiers.length === TIERS.length ? [] : tiers,
    styles: styles.length === STYLE_OPTIONS.length ? [] : styles,
    cantrans: ct.length === 1 ? ct[0] : null,
  };
}
export const anyCharFilter = f => !!(f.tiers.length || f.styles.length || f.cantrans);

export const rowTier = r => tierForScore(r.combatPerformanceScore);

// A character's fighting style is the Overview's, over its matches in view;
// the same row object is asked several times a render (chips, counts, rows).
const styleCache = new WeakMap();
export function rowStyles(r) {
  if (styleCache.has(r)) return styleCache.get(r);
  const place = placeOverview(overviewFromMatches(r.matches || []), baseline);
  const keys = fightingStyles(place.pct).map(s => s.key);
  const out = keys.length ? keys : [ALL_ROUND];
  styleCache.set(r, out);
  return out;
}

export const rowCanTransform = (r, idFor) =>
  canTransformOrFuse(idFor(r.name)) || (r.matches || []).some(m => transformCount(m) > 0);

/** Whether a row passes every set filter but `skip`. */
export function charPasses(r, f, idFor, skip = null) {
  if (skip !== 'tier' && f.tiers.length && !f.tiers.includes(rowTier(r))) return false;
  if (skip !== 'cantrans' && f.cantrans && (rowCanTransform(r, idFor) ? 'yes' : 'no') !== f.cantrans) return false;
  if (skip !== 'style' && f.styles.length && !rowStyles(r).some(k => f.styles.includes(k))) return false;
  return true;
}

export const applyCharFilters = (rows, f, idFor) => (anyCharFilter(f) ? rows.filter(r => charPasses(r, f, idFor)) : rows);

/**
 * The three chips, for App's pageChips: options counted over `rows` (the
 * characters in view) under the other two filters.
 */
export function characterChips({ rows, filters: f, update, idFor }) {
  const count = (key, pass) => rows.filter(r => charPasses(r, f, idFor, key) && pass(r)).length;
  const cnt = n => `${n.toLocaleString('en-US')} character${n === 1 ? '' : 's'}`;
  const setList = (key, all) => next => update(p => {
    const keep = [...new Set(next.map(String))];
    if (keep.length && keep.length < all) p.set(key, keep.join(',')); else p.delete(key);
  });
  const multiText = (name, vals, labelOf) => (vals.length ? (vals.length <= 2 ? vals.map(labelOf).join(', ') : `${labelOf(vals[0])} +${vals.length - 1}`) : name);
  return [
    {
      id: 'tier', name: 'Tier', multi: true, allLabel: 'Any tier',
      selected: f.tiers, set: f.tiers.length > 0,
      label: f.tiers.length ? `Tier: ${f.tiers.join(', ')}` : 'Tier',
      options: TIERS.map(t => ({ v: t, l: `${t}: ${TIER_LABELS[t] || ''}`.replace(/: $/, ''), cnt: cnt(count('tier', r => rowTier(r) === t)) })),
      onChange: setList('tier', TIERS.length),
    },
    {
      id: 'style', name: 'Fighting style', multi: true, allLabel: 'Any fighting style',
      selected: f.styles, set: f.styles.length > 0,
      label: multiText('Fighting style', f.styles, styleLabel),
      options: STYLE_OPTIONS.map(o => ({ v: o.v, l: o.l, cnt: cnt(count('style', r => rowStyles(r).includes(o.v))) })),
      note: "The Character page's fighting style over these matches: what it does most, against the league. A character can have two.",
      onChange: setList('style', STYLE_OPTIONS.length),
    },
    {
      id: 'cantrans', name: 'Can transform', multi: false,
      selected: f.cantrans || '', set: !!f.cantrans,
      label: f.cantrans === 'yes' ? 'Yes' : f.cantrans === 'no' ? 'No' : 'Either',
      options: [
        { v: '', l: 'Either' },
        { v: 'yes', l: 'Can transform or fuse', cnt: cnt(count('cantrans', r => rowCanTransform(r, idFor))) },
        { v: 'no', l: 'Cannot transform or fuse', cnt: cnt(count('cantrans', r => !rowCanTransform(r, idFor))) },
      ],
      onChange: v => update(p => { if (v) p.set('cantrans', v); else p.delete('cantrans'); }),
    },
  ];
}
