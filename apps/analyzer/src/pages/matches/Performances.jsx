import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ColumnsMenu from '../../shell/ColumnsMenu.jsx';
import ChipMenu from '../../shell/ChipMenu.jsx';
import StatTable from '../../shell/StatTable.jsx';
import { PAGE, SearchBox } from '../../shell/tableParts.jsx';
import { useQueryUpdate } from '../../shell/useQueryUpdate.js';
import { useIsPhone, useMediaQuery, useTableSize, PICKED_COLUMNS } from '../../shell/useMediaQuery.js';
import { usePickedColumns, pickerChip } from '../../shell/usePickedColumns.js';
import { performanceColumns } from './performanceColumns.jsx';
import {
  PERF_STATS, DEFAULT_PHONE_STATS, perfStatByKey,
  PERF_COLUMNS, PERF_COLUMN_PRESETS, PERF_DEFAULT_COLUMNS, readPerfColumns, writePerfColumns, readPerfSort, readPerfFilters, filterPerformances, performanceMatchesQuery, sortPerformances,
} from './performanceRows.js';

const PHONE_COLS_KEY = 'szl.analyzer.performances.phoneCols';
/** Where the table has room for the whole column group and a Match column of its own. */
const WIDE_QUERY = '(min-width: 1180px)';
/** Below this, picked columns: two on a phone, four on a tablet. */
const FULL_FROM = 900;

/**
 * The Performances view of /matches (`view=performances`): one row per
 * character per match in scope, for power users. It replaced the old
 * 60-column DataTable with its own search, column filters, settings gear and
 * export, and takes the analyzer's one table look instead (shell/StatTable.jsx):
 *
 *   - Filters are the scope bar's: its scope, then this view's own chips
 *     (Character, Played for, Position, Result; performanceChips.jsx).
 *   - The control row holds the search and the Columns menu (any columns, each group a preset; was a switch between groups)
 *     of figures, the Match page detail's: Combat, Moves, Attack, Defense,
 *     Mechanics and Build, so the table stays one screen wide. Below 900px
 *     the switch gives way to two picked columns, as the Characters table
 *     has on a phone.
 *   - Everything but the search and how many rows are shown is in the URL.
 *   - A row opens the Match page with that character's row open.
 *
 * Colours compare each figure with the other performances the chips leave
 * (not the search, which only finds rows), so filtering to one character
 * shows its best and worst matches.
 *
 * `rows` are performanceRows() over the scope; `linkFor(row)` is its Match
 * page link; `viewSwitch` is the page's Matches | Performances switch.
 */
export default function Performances({ rows: all, linkFor, idFor, loading, viewSwitch }) {
  const [params] = useSearchParams();
  const update = useQueryUpdate();
  const isPhone = useIsPhone();
  const wide = useMediaQuery(WIDE_QUERY);
  const size = useTableSize(FULL_FROM);
  const compact = size !== 'full';
  const n = PICKED_COLUMNS[size] || 0;
  const [picked, setPicked] = usePickedColumns(PHONE_COLS_KEY, DEFAULT_PHONE_STATS, perfStatByKey);
  const [pickerOpen, setPickerOpen] = useState(null);

  // The Columns menu's picks (`cols`; an old group link still opens its group).
  const columnKeys = readPerfColumns(params);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const { sort, dir } = readPerfSort(params);
  const filters = readPerfFilters(params);
  const filterKey = JSON.stringify(filters);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pool = useMemo(() => filterPerformances(all, filters), [all, filterKey]);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const hits = useMemo(() => (q ? pool.filter(r => performanceMatchesQuery(r, q)) : pool), [pool, q]);
  const rows = useMemo(() => sortPerformances(hits, { sort, dir }), [hits, sort, dir]);
  const [shown, setShown] = useState(PAGE);
  useEffect(() => { setShown(PAGE); }, [filterKey, q, sort, dir, all]);

  const setColumns = keys => update(p => {
    writePerfColumns(p, keys);
    // A sort on a column taken away goes back to the default.
    if (perfStatByKey(sort) && !keys.includes(sort)) { p.delete('sort'); p.delete('dir'); }
  });
  const onSort = key => update(p => {
    const byDefault = key === 'name' ? 'asc' : 'desc';
    const next = sort === key ? (dir === 'asc' ? 'desc' : 'asc') : byDefault;
    if (key === 'match' && next === 'desc') { p.delete('sort'); p.delete('dir'); return; }
    p.set('sort', key);
    if (next === byDefault) p.delete('dir'); else p.set('dir', next);
  });

  if (!all.length) {
    return (
      <div>
        <div className="mb-3">{viewSwitch}</div>
        <div className="rounded-[10px] border border-solid border-gray-700 bg-shell-panel px-6 py-8 text-center text-slate-400">
          {loading ? 'Loading match data…' : 'No matches in this scope. Widen the filters above.'}
        </div>
      </div>
    );
  }

  const layout = wide ? 'wide' : compact ? 'compact' : 'mid';
  const count = (
    <span className="whitespace-nowrap text-[13px] text-slate-400">
      <b className="font-semibold text-white">{rows.length.toLocaleString('en-US')}</b> performance{rows.length === 1 ? '' : 's'}
    </span>
  );
  const search = (
    <SearchBox value={query} onChange={setQuery} placeholder="Search characters, teams, matches, maps"
      className={compact ? 'w-full' : 'w-[300px]'} />
  );

  return (
    <div>
      {/* The page's own control row: the view and column switches, the count and the search. */}
      {compact ? (
        <>
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-3">
            {viewSwitch}
            <div className="flex items-center gap-1.5">
              {[...Array(n).keys()].map(slot => (
                <ChipMenu key={slot} isPhone={isPhone} open={pickerOpen === slot} onOpenChange={o => setPickerOpen(o ? slot : null)}
                  chip={pickerChip({ slot, shown: n, cols: picked, stats: PERF_STATS, onPick: (i, v) => { setPicked(i, v); setPickerOpen(null); } })} />
              ))}
            </div>
          </div>
          <div className="mb-3">{search}</div>
        </>
      ) : (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {viewSwitch}
            <ColumnsMenu columns={PERF_COLUMNS} selected={columnKeys} presets={PERF_COLUMN_PRESETS} onChange={setColumns}
              isPhone={isPhone} open={columnsOpen} onOpenChange={setColumnsOpen} />
          </div>
          <div className="flex items-center gap-3">{count}{search}</div>
        </div>
      )}

      <StatTable columns={performanceColumns({ layout, keys: columnKeys, picked: picked.slice(0, n), idFor, count: rows.length })}
        roomy={columnKeys.length > PERF_DEFAULT_COLUMNS.length}
        rows={rows} pool={pool} sort={sort} dir={dir} onSort={onSort} linkFor={linkFor}
        shown={shown} onMore={() => setShown(n => n + PAGE)} isPhone={compact}
        empty={q ? `No performance in this scope matches “${query.trim()}”.` : 'No performance matches these filters.'} />
    </div>
  );
}
