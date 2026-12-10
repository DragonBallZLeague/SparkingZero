import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { NAV_H, SCOPE_H } from './ScopeBar.jsx';
import { HEAD, SortHead, StatCell, ShowMore } from './tableParts.jsx';
import { placements } from '../pages/characters/characterRows.js';

/**
 * THE list table: the one look every table in the analyzer takes, so a new
 * table is a list of columns rather than another hand-made grid. Every stat
 * table is built on it (since 2026-09-30 the Characters, Teams, Team page
 * Roster and Opponents and the Builds tables too, which drew it by hand and
 * were its model).
 *
 * What it draws, as "Visual direction" settled: one panel, a sticky header
 * under the scope bar, 46px rows split by hairlines, right-aligned figures,
 * sortable headers (orange while sorted, with the arrow), and a row that opens
 * something. A stat cell is the number, white, over a thin bar for its size
 * in the column, green for the top fifth of `pool` and red for the bottom
 * fifth, grey between. Long lists show `shown` rows and a "Show more" foot.
 *
 * `columns`, left to right:
 *   key            the sort key (what the URL's `sort` says) and React key
 *   label, short   the header, and a phone's shorter one
 *   width          its grid track ('64px', 'minmax(64px,1fr)')
 *   align          'right' (default) or 'left'
 *   sort           whether its header sorts (default: stat columns do)
 *   title          the header's tooltip
 *   unit           a small second line under the header ("/min": Meta AI
 *                  strategies' action columns, beside style columns of
 *                  similar names)
 *   A stat column gives `get(row)` (a number, or null for "does not have it",
 *   shown "–") with `fmt(value)` or `text(row)`, and `dir`: 1 when higher is
 *   better, -1 lower, 0 neither (no colour). `diverge: true` draws a signed
 *   figure's bar either way from a centre line (Meta's style shifts);
 *   `tint` gives a `dir: 0` column's bars a colour of its own (Meta
 *   Capsules' build types). `thin(row)` marks one cell's figure as resting
 *   on too little data of its own (faded, its number dimmed; Meta's
 *   Transform column), and `cellTitle(row)` is a cell's tooltip.
 *   Any other column gives `cell(row, index)`.
 *
 * `rows` are already filtered and sorted; `pool` is what the bars and colours
 * measure against (by default the rows; pass the unsearched list so a search
 * does not recolour the table). A row opens `linkFor(row)` when that gives a
 * path, else calls `onPick(row)` when given; `faded(row)` is a thin sample's
 * look, and `rowTitle(row)` a row's tooltip.
 *
 * For a table with a detail (Meta's layout A: the detail beside the table on a
 * wide screen, under its row when narrower), `selected` is the picked row's
 * key, drawn as the Builds table draws it, and `expanded` a row's key whose
 * `renderExpanded(row)` shows under it, on the darker `.surface-inset`.
 */
export default function StatTable({
  columns: givenColumns, rows, pool = rows, rowKey = r => r.id, sort = null, dir = 'desc', onSort = null,
  linkFor = null, onPick = null, faded = null, rowTitle = null, shown = Infinity, onMore = null,
  selected = null, expanded = null, renderExpanded = null,
  isPhone = false, empty = 'Nothing matches.', className = '',
  // How many leading columns stay pinned when it scrolls sideways (default: those before the first figure).
  freeze = null,
  // Give the figure columns a wider minimum (ROOMY_PX), for a long picked set that scrolls anyway.
  roomy = false,
}) {
  const pad = isPhone ? 10 : 14; // px-2.5 / sm:px-3.5
  const gap = isPhone ? 8 : 12;
  // The narrowest the columns go: each track's px minimum, gaps and padding.
  // Wider than the panel, the table scrolls sideways (useWideScroll). A
  // `roomy` table (more columns picked than the standard set, so it scrolls)
  // gives its figure columns room: at their tightest a header wrapped to
  // three lines and longer words ran into the next column (the league,
  // 2026-12-09). Decided by the caller, not by measuring, so a table just too
  // wide does not jump to a much wider one.
  const widthOf = cs => cs.reduce((n, c) => n + minPx(c.width), 0) + gap * (cs.length - 1) + 2 * pad;
  const columns = roomy && !isPhone
    ? givenColumns.map(c => (c.get && minPx(c.width) < ROOMY_PX && /minmax/.test(c.width) ? { ...c, width: `minmax(${ROOMY_PX}px,1fr)` } : c))
    : givenColumns;
  const minWidth = widthOf(columns);

  const stats = columns.filter(c => c.get);
  const statKey = stats.map(c => c.key).join(',');
  const place = useMemo(() => Object.fromEntries(stats.map(c => [c.key, placements(pool, c)])),
    // statKey is the stat columns' identity; the column objects are rebuilt each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pool, statKey]);
  const max = useMemo(() => Object.fromEntries(stats.map(c => {
    let m = 0;
    for (const r of pool) { const v = c.diverge ? Math.abs(c.get(r) || 0) : c.get(r); if (v > m) m = v; }
    return [c.key, m];
  })),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [pool, statKey]);

  const grid = {
    display: 'grid',
    gridTemplateColumns: columns.map(c => c.width).join(' '),
    alignItems: 'center',
    columnGap: gap,
    minWidth,
  };
  // The columns before the first figure (the place, the name, a tier) stay
  // pinned on the left while the rest scroll under them; not on a phone, whose
  // layout always fits.
  const freezeN = isPhone ? 0 : (freeze !== null ? freeze : Math.max(0, columns.findIndex(c => c.get)));
  const lefts = [];
  columns.slice(0, freezeN).reduce((x, c) => { lefts.push(x); return x + minPx(c.width) + gap; }, pad);
  const frozen = (i, node, key) => {
    if (i >= freezeN) return node;
    const first = i === 0;
    return (
      <div key={key} className={`szl-frozen ${i === freezeN - 1 ? 'szl-frozen-last' : ''}`}
        style={{ position: 'sticky', left: first ? 0 : lefts[i], zIndex: 2, alignSelf: 'stretch', display: 'flex', alignItems: 'center',
          marginLeft: first ? -pad : 0, paddingLeft: first ? pad : 0, marginRight: -gap, paddingRight: gap }}>
        <div className="min-w-0 flex-1">{node}</div>
      </div>
    );
  };
  const wide = useWideScroll(minWidth);
  const list = rows.slice(0, shown);
  const padClass = 'px-2.5 sm:px-3.5';

  const header = (c, i) => {
    const text = isPhone && c.short ? c.short : c.label;
    const label = c.unit ? (
      <span className={`inline-flex flex-col ${c.align === 'left' ? 'items-start' : 'items-end'}`}>
        {text}<span className="text-[10px] font-medium normal-case tracking-normal text-slate-500">{c.unit}</span>
      </span>
    ) : text;
    const left = c.align === 'left';
    const sortable = onSort && (c.sort !== undefined ? c.sort : !!c.get);
    const node = sortable
      ? <SortHead key={c.key} label={label} on={sort === c.key} dir={dir} onClick={() => onSort(c.key)} left={left} title={c.title} />
      : <div key={c.key} title={c.title} className={`${HEAD} text-slate-400 ${left ? '' : 'text-right'}`}>{label}</div>;
    return frozen(i, node, c.key);
  };

  const cellOf = (c, r, i, ci) => {
    if (!c.get) return frozen(ci, <React.Fragment key={c.key}>{c.cell(r, i)}</React.Fragment>, c.key);
    const v = c.get(r);
    const text = c.text ? c.text(r) : v === null || v === undefined ? '–' : c.fmt(v);
    return frozen(ci, <StatCell key={c.key} text={text} value={v || 0} max={max[c.key]} p={v === null || v === undefined ? null : place[c.key](v)}
      faded={!!(faded && faded(r))} diverge={!!c.diverge} tint={c.tint || null}
      thin={!!(c.thin && v !== null && v !== undefined && c.thin(r))} title={c.cellTitle ? c.cellTitle(r) : undefined} />, c.key);
  };

  return (
    <div ref={wide.panelRef} className={`relative min-w-0 rounded-[10px] border border-solid border-gray-700 bg-shell-panel ${wide.scrolled ? 'szl-scrolled' : ''} ${className}`}>
      <div className="sticky z-10 rounded-t-[10px] border-0 border-b border-solid border-gray-700 bg-shell-panel" style={{ top: NAV_H + SCOPE_H }}>
        {/* The header row is also a handle: drag it to move the table sideways. */}
        <div ref={wide.headRef} {...wide.dragProps} className={`overflow-hidden rounded-t-[10px] ${wide.wide ? 'cursor-grab' : ''} ${wide.dragging ? '!cursor-grabbing select-none' : ''}`}>
          <div className={`min-h-[38px] ${padClass}`} style={grid}>{columns.map(header)}</div>
        </div>
      </div>

      {/* The last row loses its rule: the panel's edge, or "Show more", takes its place. */}
      <div ref={wide.bodyRef} className="overflow-x-auto">
        <div className="[&>*:last-child]:border-b-0" style={{ minWidth }}>
          {list.map((r, i) => {
            const key = rowKey(r);
            const to = linkFor ? linkFor(r) : null;
            const on = selected !== null && selected === key;
            const open = expanded !== null && expanded === key && renderExpanded;
            const rowClass = `szl-row ${on ? 'szl-row-on' : ''} min-h-[46px] ${padClass} no-underline text-inherit border-0 border-b border-solid border-gray-700/50 ${
              on ? 'bg-brand/[.12] shadow-[inset_2px_0_0_#f97316]' : 'hover:bg-slate-400/5'}`;
            const cells = columns.map((c, ci) => cellOf(c, r, i, ci));
            const title = rowTitle ? rowTitle(r) : undefined;
            let row;
            if (to) row = <Link to={to} title={title} style={grid} className={rowClass}>{cells}</Link>;
            else if (onPick) {
              row = (
                <div role="button" tabIndex={0} title={title} style={grid} className={`${rowClass} cursor-pointer`}
                  aria-pressed={selected !== null ? on : undefined} aria-expanded={renderExpanded ? !!open : undefined}
                  onClick={() => onPick(r)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(r); } }}>
                  {cells}
                </div>
              );
            } else row = <div title={title} style={grid} className={rowClass}>{cells}</div>;
            if (!open) return <React.Fragment key={key}>{row}</React.Fragment>;
            return (
              <React.Fragment key={key}>
                {row}
                {/* The detail stays the panel's width, in view, however far the table is scrolled. */}
                <div className={`surface-inset sticky left-0 border-0 border-b border-solid border-gray-700/50 last:rounded-b-[10px] ${isPhone ? 'px-2.5 pb-3 pt-2.5' : 'px-3.5 pb-3.5 pt-3'}`}
                  style={{ width: wide.wide ? wide.viewWidth : undefined }}>
                  {renderExpanded(r)}
                </div>
              </React.Fragment>
            );
          })}
          {!list.length && <div className="sticky left-0 p-7 text-center text-slate-400" style={{ width: wide.wide ? wide.viewWidth : undefined }}>{empty}</div>}
        </div>
      </div>

      {/* The scrollbar, held at the bottom of the screen while the table is in
          view and at the table's own bottom at its end; only when it scrolls. */}
      {wide.wide && (
        <div ref={wide.barRef} className="szl-hbar sticky bottom-0 z-[5] border-0 border-t border-solid border-gray-700 bg-shell-panel" style={{ overflowX: 'auto', overflowY: 'hidden' }}>
          <div style={{ width: minWidth, height: 1 }} />
        </div>
      )}
      {/* More columns off to the right. */}
      {wide.wide && !wide.atEnd && (
        <div aria-hidden="true" className="pointer-events-none absolute top-0 bottom-0 right-0 z-[11] w-8 rounded-r-[10px] bg-gradient-to-r from-transparent to-shell-panel" />
      )}

      {onMore && <ShowMore left={rows.length - list.length} onClick={onMore} />}
    </div>
  );
}

/** A figure column's narrowest width once its table scrolls sideways. */
const ROOMY_PX = 100;

/** A grid track's narrowest width in px: '64px' 64, 'minmax(230px,2.2fr)' 230, 'minmax(0,1fr)' 0. */
const minPx = w => { const m = String(w || '').match(/(\d+(?:\.\d+)?)px/); return m ? Number(m[1]) : 0; };

/**
 * A table wider than its panel (2026-12-09): the header, the rows and the
 * bottom scrollbar are three boxes kept at one scroll position; dragging the
 * header moves them (a press that moves under 5px is still a click, so a sort);
 * Shift + wheel, a trackpad or a finger scroll the rows as usual.
 */
function useWideScroll(minWidth) {
  const panelRef = useRef(null), headRef = useRef(null), bodyRef = useRef(null), barRef = useRef(null);
  const [state, setState] = useState({ wide: false, atEnd: true, scrolled: false, viewWidth: 0 });
  const [dragging, setDragging] = useState(false);
  const x = useRef(0);
  const dragged = useRef(false);

  const measure = useCallback(() => {
    const body = bodyRef.current;
    if (!body) return;
    const max = body.scrollWidth - body.clientWidth;
    const next = { wide: max > 1, atEnd: x.current >= max - 1, scrolled: x.current > 0, viewWidth: body.clientWidth };
    setState(s => (s.wide === next.wide && s.atEnd === next.atEnd && s.scrolled === next.scrolled && s.viewWidth === next.viewWidth ? s : next));
  }, []);
  const go = useCallback(to => {
    const body = bodyRef.current;
    if (!body) return;
    const max = Math.max(0, body.scrollWidth - body.clientWidth);
    x.current = Math.max(0, Math.min(max, to));
    for (const el of [headRef.current, body, barRef.current]) if (el && el.scrollLeft !== x.current) el.scrollLeft = x.current;
    measure();
  }, [measure]);

  useEffect(() => {
    const els = [headRef.current, bodyRef.current, barRef.current].filter(Boolean);
    const on = e => { if (e.target.scrollLeft !== x.current) go(e.target.scrollLeft); };
    els.forEach(el => el.addEventListener('scroll', on, { passive: true }));
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => go(x.current)) : null;
    if (ro && bodyRef.current) ro.observe(bodyRef.current);
    go(x.current);
    return () => { els.forEach(el => el.removeEventListener('scroll', on)); if (ro) ro.disconnect(); };
  }, [go, minWidth, state.wide]);

  const dragProps = {
    onPointerDown: e => {
      if (e.button !== 0 || !state.wide) return;
      const x0 = e.clientX, s0 = x.current;
      dragged.current = false;
      const move = ev => {
        const dx = ev.clientX - x0;
        if (!dragged.current && Math.abs(dx) > 5) { dragged.current = true; setDragging(true); }
        if (dragged.current) go(s0 - dx);
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        setDragging(false);
        // the click that ends a drag is not a sort
        setTimeout(() => { dragged.current = false; }, 0);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    },
    onClickCapture: e => { if (dragged.current) { e.stopPropagation(); e.preventDefault(); } },
  };
  return { panelRef, headRef, bodyRef, barRef, dragProps, dragging, ...state };
}

/** The "#" column: the row's place in the current sort. */
export const RANK_COLUMN = {
  key: '#', label: '#', width: '28px', sort: false,
  cell: (r, i) => <div className="text-right text-xs text-slate-500 tabular-nums">{i + 1}</div>,
};
